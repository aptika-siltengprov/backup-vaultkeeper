import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { deleteUptimeProject } from '@/services/delete-uptime-project'
import { fetchUptimeMonitors } from '@/services/fetch-uptime-monitors'
import { fetchUptimeProjects } from '@/services/fetch-uptime-projects'
import type { UptimeMonitor, UptimeProject } from '@/types/uptime'
import {
  RiAddLine,
  RiDeleteBinLine,
  RiEditLine,
  RiFolderLine,
  RiSearchLine,
} from '@remixicon/react'
import { Await, createFileRoute, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { HealthBadge } from './-components/health-badge'
import { ProjectModal } from './-components/project-modal'

export const Route = createFileRoute('/_auth/uptime/projects/')({
  staticData: {
    breadcrumb: 'Projects',
  },
  loader: async () => {
    const projectsPromise = fetchUptimeProjects()
    const monitorsPromise = fetchUptimeMonitors().catch(() => [] as UptimeMonitor[])
    return { projectsPromise, monitorsPromise }
  },
  component: UptimeProjectsPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load uptime projects. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function UptimeProjectsPage() {
  const { projectsPromise, monitorsPromise } = Route.useLoaderData() as {
    projectsPromise: Promise<UptimeProject[]>
    monitorsPromise: Promise<UptimeMonitor[]>
  }

  return (
    <div className="space-y-6 pt-4">
      <Await
        promise={Promise.all([projectsPromise, monitorsPromise])}
        fallback={<TableSkeleton rowCount={4} columnWidths={['w-36', 'w-24', 'w-48']} />}
      >
        {([projects, monitors]) => (
          <UptimeProjectsContent projects={projects} monitors={monitors} />
        )}
      </Await>
    </div>
  )
}

function UptimeProjectsContent({
  projects,
  monitors,
}: {
  projects: UptimeProject[]
  monitors: UptimeMonitor[]
}) {
  const router = useRouter()
  const [search, setSearch] = React.useState('')
  const [modalOpen, setModalOpen] = React.useState(false)
  const [editingProject, setEditingProject] = React.useState<UptimeProject | null>(null)
  const [deletingProject, setDeletingProject] = React.useState<UptimeProject | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)
  const [deleteError, setDeleteError] = React.useState<string | null>(null)

  const monitorsByProjectId = React.useMemo(() => {
    const map = new Map<number, number>()
    for (const m of monitors) {
      if (m.projectId != null) {
        map.set(m.projectId, (map.get(m.projectId) ?? 0) + 1)
      }
    }
    return map
  }, [monitors])

  const filteredProjects = React.useMemo(() => {
    const query = search.toLowerCase().trim()
    if (!query) return projects
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(query) ||
        p.slug.toLowerCase().includes(query) ||
        (p.description && p.description.toLowerCase().includes(query)),
    )
  }, [projects, search])

  async function handleDeleteConfirm() {
    if (!deletingProject) return
    setIsDeleting(true)
    setDeleteError(null)

    try {
      const res = await deleteUptimeProject(deletingProject.id)
      if (!res.success) {
        setDeleteError(res.error ?? 'Failed to delete project')
        setIsDeleting(false)
        return
      }

      toast.success('Project deleted successfully')
      await router.invalidate()
      setDeletingProject(null)
    } catch (err) {
      setDeleteError((err as Error).message || 'Unexpected error')
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Projects</h1>
          <p className="text-xs text-muted-foreground">
            Browse system hierarchies, service rollups, and manage top-level containers
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingProject(null)
            setModalOpen(true)
          }}
          className="gap-1.5"
        >
          <RiAddLine className="size-4" />
          New Project
        </Button>
      </div>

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
              monitorsByProjectId.get(project.id) ??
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
                        className="text-base font-semibold hover:underline flex items-center gap-1.5 truncate"
                      >
                        <RiFolderLine className="size-4 text-muted-foreground shrink-0" />
                        <span className="truncate">{project.name}</span>
                      </Link>
                      <p className="text-xs text-muted-foreground font-mono">{project.slug}</p>
                    </div>
                    <HealthBadge state={project.healthState} />
                  </div>
                  {project.description ? (
                    <CardDescription className="text-xs line-clamp-2 mt-2">
                      {project.description}
                    </CardDescription>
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
                        onClick={() => {
                          setDeleteError(null)
                          setDeletingProject(project)
                        }}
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

      <ProjectModal open={modalOpen} onOpenChange={setModalOpen} project={editingProject} />

      <ConfirmDialog
        open={Boolean(deletingProject)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingProject(null)
            setDeleteError(null)
          }
        }}
        title="Delete Project"
        description={`Are you sure you want to delete "${deletingProject?.name}"? All associated services and monitors will be permanently removed.`}
        confirmText="Delete"
        loading={isDeleting}
        error={deleteError}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  )
}
