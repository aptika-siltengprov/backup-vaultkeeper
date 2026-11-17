import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { EmptyState, TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  archiveProject,
  ProjectAvatar,
  ProjectDeleteDialog,
  ProjectModal,
  type Project,
} from '@/features/projects'
import { deleteUptimeProject, deleteUptimeService } from '../../api/uptime-projects-api.js'
import type { UptimeMonitor, UptimeProject, UptimeService } from '../../types/index.js'
import { RiAddLine, RiArchiveLine, RiDeleteBinLine, RiEditLine } from '@remixicon/react'
import { Await, useNavigate, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { HealthBadge } from '../shared/health-badge.js'
import { ServiceModal } from './service-modal.js'
import { ServiceCard } from './service-card.js'

export interface UptimeProjectDetailPageProps {
  projectPromise: Promise<UptimeProject>
  monitorsPromise: Promise<UptimeMonitor[]>
}

export function UptimeProjectDetailPage({
  projectPromise,
  monitorsPromise,
}: UptimeProjectDetailPageProps) {
  return (
    <PageWrapper>
      <Await
        promise={Promise.all([projectPromise, monitorsPromise])}
        fallback={<TableSkeleton rowCount={5} columnWidths={['w-48', 'w-32', 'w-24', 'w-24']} />}
      >
        {([project, monitors]) => <ProjectDetailContent project={project} monitors={monitors} />}
      </Await>
    </PageWrapper>
  )
}

function ProjectDetailContent({
  project,
  monitors,
}: {
  project: UptimeProject
  monitors: UptimeMonitor[]
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const [collapsedServices, setCollapsedServices] = React.useState<Record<number, boolean>>({})
  const [serviceModalOpen, setServiceModalOpen] = React.useState(false)
  const [editingService, setEditingService] = React.useState<UptimeService | null>(null)
  const [deletingService, setDeletingService] = React.useState<UptimeService | null>(null)
  const [isDeletingService, setIsDeletingService] = React.useState(false)
  const [deleteServiceError, setDeleteServiceError] = React.useState<string | null>(null)
  const [projectModalOpen, setProjectModalOpen] = React.useState(false)
  const [deleteProjectOpen, setDeleteProjectOpen] = React.useState(false)
  const [isDeletingProject, setIsDeletingProject] = React.useState(false)

  const monitorsByServiceId = React.useMemo(() => {
    const map = new Map<number, UptimeMonitor[]>()
    for (const m of monitors) {
      const list = map.get(m.serviceId) ?? []
      list.push(m)
      map.set(m.serviceId, list)
    }
    return map
  }, [monitors])

  function toggleService(serviceId: number) {
    setCollapsedServices((prev) => ({
      ...prev,
      [serviceId]: !prev[serviceId],
    }))
  }

  async function handleDeleteServiceConfirm() {
    if (!deletingService) return
    setIsDeletingService(true)
    setDeleteServiceError(null)

    try {
      const res = await deleteUptimeService(deletingService.id)
      if (!res.success) {
        setDeleteServiceError(res.error ?? 'Failed to delete service')
        setIsDeletingService(false)
        return
      }

      toast.success('Service deleted successfully')
      await router.invalidate()
      setDeletingService(null)
    } catch (err) {
      setDeleteServiceError((err as Error).message || 'Unexpected error')
    } finally {
      setIsDeletingService(false)
    }
  }

  async function handleArchiveProject() {
    try {
      const res = await archiveProject(project.id)
      if (!res.success) {
        toast.error(res.error ?? 'Failed to archive project')
        return
      }
      toast.success('Project archived')
      await navigate({ to: '/uptime/projects' })
    } catch (err) {
      toast.error((err as Error).message || 'Unexpected error')
    }
  }

  async function handleDeleteProjectConfirm() {
    setIsDeletingProject(true)
    try {
      const res = await deleteUptimeProject(project.id)
      if (!res.success) {
        toast.error(res.error ?? 'Failed to delete project')
        setIsDeletingProject(false)
        return
      }
      toast.success('Project deleted successfully')
      setDeleteProjectOpen(false)
      await navigate({ to: '/uptime/projects' })
    } catch (err) {
      toast.error((err as Error).message || 'Unexpected error')
    } finally {
      setIsDeletingProject(false)
    }
  }

  const services = project.services || []

  usePageHeader({
    title: project.name,
    description: project.description || `${project.slug} • ${services.length} services`,
    action: {
      label: 'Add Service',
      icon: <RiAddLine />,
      onClick: () => {
        setEditingService(null)
        setServiceModalOpen(true)
      },
    },
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <ProjectAvatar name={project.name} logoUrl={project.logoUrl ?? null} size="sm" />
          <span className="text-sm font-mono text-muted-foreground">
            {project.key ?? project.slug}
          </span>
          <HealthBadge state={project.healthState} />
          {project.tags?.map((tag) => (
            <Badge key={tag} variant="secondary" className="text-[10px]">
              {tag}
            </Badge>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setProjectModalOpen(true)}
            className="gap-1.5"
          >
            <RiEditLine className="size-4" />
            Edit Project
          </Button>
          <Button variant="ghost" size="sm" onClick={handleArchiveProject} className="gap-1.5">
            <RiArchiveLine className="size-4" />
            Archive Project
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleteProjectOpen(true)}
            className="gap-1.5 text-destructive hover:text-destructive"
          >
            <RiDeleteBinLine className="size-4" />
            Delete Project
          </Button>
        </div>

        <div className="flex items-center gap-2"></div>
      </div>

      {services.length === 0 ? (
        <EmptyState message="No services found in this project. Create a service to organize monitors." />
      ) : (
        <div className="space-y-4">
          {services.map((service) => (
            <ServiceCard
              key={service.id}
              service={service}
              monitors={monitorsByServiceId.get(service.id) || []}
              isCollapsed={Boolean(collapsedServices[service.id])}
              onToggle={() => toggleService(service.id)}
              onEdit={() => {
                setEditingService(service)
                setServiceModalOpen(true)
              }}
              onDelete={() => {
                setDeleteServiceError(null)
                setDeletingService(service)
              }}
            />
          ))}
        </div>
      )}

      <ServiceModal
        open={serviceModalOpen}
        onOpenChange={setServiceModalOpen}
        projectId={project.id}
        service={editingService}
      />

      <ProjectModal
        open={projectModalOpen}
        onOpenChange={setProjectModalOpen}
        project={project as unknown as Project}
        onSuccess={() => router.invalidate()}
      />

      <ProjectDeleteDialog
        open={deleteProjectOpen}
        onOpenChange={setDeleteProjectOpen}
        projectName={project.name}
        isPending={isDeletingProject}
        onConfirm={handleDeleteProjectConfirm}
      />

      <ConfirmDialog
        open={Boolean(deletingService)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingService(null)
            setDeleteServiceError(null)
          }
        }}
        title="Delete Service"
        description={`Are you sure you want to delete "${deletingService?.name}"? All associated monitors will be permanently removed.`}
        confirmText="Delete"
        loading={isDeletingService}
        error={deleteServiceError}
        onConfirm={handleDeleteServiceConfirm}
      />
    </div>
  )
}
