import { PageWrapper } from '@/components/shared/page-wrapper'
import { EmptyState, TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  archiveProject,
  ProjectAvatar,
  ProjectDeleteDialog,
  ProjectModal,
  type Project,
} from '@/features/projects'
import { deleteUptimeProject } from '../../api/uptime-projects-api.js'
import type { UptimeProject } from '../../types/index.js'
import {
  RiAddLine,
  RiArchiveLine,
  RiDeleteBinLine,
  RiEditLine,
  RiSearchLine,
} from '@remixicon/react'
import { Await, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { HealthBadge } from '../shared/health-badge.js'

export interface UptimeProjectsPageProps {
  projectsPromise: Promise<UptimeProject[]>
}

export function UptimeProjectsPage({ projectsPromise }: UptimeProjectsPageProps) {
  return (
    <PageWrapper>
      <Await
        promise={projectsPromise}
        fallback={<TableSkeleton rowCount={4} columnWidths={['w-36', 'w-24', 'w-48']} />}
      >
        {(projects) => <UptimeProjectsContent projects={projects} />}
      </Await>
    </PageWrapper>
  )
}

function UptimeProjectsContent({ projects }: { projects: UptimeProject[] }) {
  const router = useRouter()
  const [search, setSearch] = React.useState('')
  const [modalOpen, setModalOpen] = React.useState(false)
  const [editingProject, setEditingProject] = React.useState<UptimeProject | null>(null)
  const [deletingProject, setDeletingProject] = React.useState<UptimeProject | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const filteredProjects = React.useMemo(() => {
    const query = search.toLowerCase().trim()
    if (!query) return projects
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(query) ||
        p.slug.toLowerCase().includes(query) ||
        (p.key && p.key.toLowerCase().includes(query)) ||
        (p.description && p.description.toLowerCase().includes(query)),
    )
  }, [projects, search])

  async function handleArchive(project: UptimeProject) {
    try {
      const res = await archiveProject(project.id)
      if (!res.success) {
        toast.error(res.error ?? 'Failed to archive project')
        return
      }
      toast.success('Project archived')
      await router.invalidate()
    } catch (err) {
      toast.error((err as Error).message || 'Unexpected error')
    }
  }

  async function handleDeleteConfirm() {
    if (!deletingProject) return
    setIsDeleting(true)

    try {
      const res = await deleteUptimeProject(deletingProject.id)
      if (!res.success) {
        toast.error(res.error ?? 'Failed to delete project')
        setIsDeleting(false)
        return
      }

      toast.success('Project deleted successfully')
      await router.invalidate()
      setDeletingProject(null)
    } catch (err) {
      toast.error((err as Error).message || 'Unexpected error')
    } finally {
      setIsDeleting(false)
    }
  }

  usePageHeader({
    title: 'Projects',
    description: 'Browse system hierarchies, service rollups, and manage top-level containers',
    action: {
      label: 'New Project',
      icon: <RiAddLine />,
      onClick: () => {
        setEditingProject(null)
        setModalOpen(true)
      },
    },
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 max-w-sm">
        <div className="relative w-full">
          <RiSearchLine className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Search projects..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      {filteredProjects.length === 0 ? (
        <EmptyState
          message={
            projects.length === 0
              ? 'No projects found. Create your first project to start monitoring.'
              : 'No projects match your search.'
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((project) => {
            const serviceCount = project.servicesCount ?? project.services?.length ?? 0
            const monitorCount =
              project.monitorsCount ??
              project.services?.reduce((acc, s) => acc + (s.monitorsCount ?? 0), 0) ??
              0

            return (
              <Card
                key={project.id}
                className="flex flex-col justify-between hover:border-primary/50 transition-colors"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <Link
                        to="/uptime/projects/$projectId"
                        params={{ projectId: String(project.id) }}
                        className="text-base font-semibold hover:underline flex items-center gap-2 truncate"
                      >
                        <ProjectAvatar
                          name={project.name}
                          logoUrl={project.logoUrl ?? null}
                          size="sm"
                        />
                        <span className="truncate">{project.name}</span>
                      </Link>
                      <p className="text-xs text-muted-foreground font-mono">
                        {project.key ?? project.slug}
                      </p>
                    </div>
                    <HealthBadge state={project.healthState} />
                  </div>
                  {project.description ? (
                    <CardDescription className="text-xs line-clamp-2 mt-2">
                      {project.description}
                    </CardDescription>
                  ) : null}
                  {project.tags && project.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {project.tags.map((tag) => (
                        <Badge key={tag} variant="secondary" className="text-[10px]">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </CardHeader>

                <CardContent className="pt-0">
                  <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                    <div className="flex items-center gap-3">
                      <span>
                        {serviceCount} {serviceCount === 1 ? 'service' : 'services'}
                      </span>
                      <span>•</span>
                      <span>
                        {monitorCount} {monitorCount === 1 ? 'monitor' : 'monitors'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingProject(project)
                          setModalOpen(true)
                        }}
                        aria-label={`Edit ${project.name}`}
                        className="h-8 w-8 p-0"
                      >
                        <RiEditLine className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleArchive(project)}
                        aria-label={`Archive ${project.name}`}
                        className="h-8 w-8 p-0"
                      >
                        <RiArchiveLine className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeletingProject(project)}
                        aria-label={`Delete ${project.name}`}
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                      >
                        <RiDeleteBinLine className="size-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <ProjectModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        project={editingProject as unknown as Project | null}
        onSuccess={() => router.invalidate()}
      />

      <ProjectDeleteDialog
        open={Boolean(deletingProject)}
        onOpenChange={(open) => {
          if (!open) setDeletingProject(null)
        }}
        projectName={deletingProject?.name ?? ''}
        isPending={isDeleting}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  )
}
