import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatRelativeTime } from '@/lib/date'
import { TASK_STATUSES } from '@/lib/task-constants'
import { deleteProject } from '@/services/delete-project'
import { deleteTask } from '@/services/delete-task'
import { fetchArchivedTasks } from '@/services/fetch-archived-tasks'
import { fetchProjects } from '@/services/fetch-projects'
import { updateProject } from '@/services/update-project'
import { updateTask } from '@/services/update-task'
import type { Project, TaskWithProjectRecord } from '@/types'
import { RiArchiveLine, RiDeleteBinLine, RiRestartLine } from '@remixicon/react'
import { Await, createFileRoute, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'

export const Route = createFileRoute('/_auth/archived')({
  staticData: {
    breadcrumb: 'Archived',
  },
  loader: async () => ({
    projectsPromise: fetchProjects(true),
    archivedTasksPromise: fetchArchivedTasks(),
  }),
  component: ArchivedPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load archived items. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

function ArchivedContent({
  projects,
  initialArchivedTasks,
}: {
  projects: Project[]
  initialArchivedTasks: TaskWithProjectRecord[]
}) {
  const router = useRouter()
  const archivedProjects = React.useMemo(
    () => projects.filter((p) => p.archivedAt !== null),
    [projects],
  )

  const [activeTab, setActiveTab] = React.useState<'projects' | 'tasks'>('projects')
  const [selectedProjectId, setSelectedProjectId] = React.useState<string>('all')
  const [archivedTasks, setArchivedTasks] =
    React.useState<TaskWithProjectRecord[]>(initialArchivedTasks)
  const [loadingTasks, setLoadingTasks] = React.useState(false)

  const [busyProjectId, setBusyProjectId] = React.useState<number | null>(null)
  const [busyTaskId, setBusyTaskId] = React.useState<number | null>(null)

  const [deleteProjectTarget, setDeleteProjectTarget] = React.useState<Project | null>(null)
  const [deletingProject, setDeletingProject] = React.useState(false)
  const [deleteProjectError, setDeleteProjectError] = React.useState<string | null>(null)

  const [deleteTaskTarget, setDeleteTaskTarget] = React.useState<TaskWithProjectRecord | null>(null)
  const [deletingTask, setDeletingTask] = React.useState(false)
  const [deleteTaskError, setDeleteTaskError] = React.useState<string | null>(null)

  const [prevInitialTasks, setPrevInitialTasks] = React.useState(initialArchivedTasks)
  if (initialArchivedTasks !== prevInitialTasks) {
    setPrevInitialTasks(initialArchivedTasks)
    setArchivedTasks(initialArchivedTasks)
  }

  const reloadTasks = React.useCallback(async (projectFilter: string) => {
    setLoadingTasks(true)
    try {
      const parsedId = projectFilter === 'all' ? undefined : Number(projectFilter)
      const list = await fetchArchivedTasks(parsedId)
      setArchivedTasks(list)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load archived tasks')
    } finally {
      setLoadingTasks(false)
    }
  }, [])

  const handleProjectFilterChange = (value: string) => {
    setSelectedProjectId(value)
    void reloadTasks(value)
  }

  const handleRestoreProject = async (project: Project) => {
    setBusyProjectId(project.id)
    const result = await updateProject(project.id, { archived: false })
    setBusyProjectId(null)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(`Restored "${project.name}"`)
    await router.invalidate()
  }

  const handleDeleteProjectConfirm = async () => {
    if (!deleteProjectTarget) return
    setDeletingProject(true)
    setDeleteProjectError(null)
    const result = await deleteProject(deleteProjectTarget.id)
    setDeletingProject(false)
    if (!result.success) {
      setDeleteProjectError(result.error)
      return
    }
    toast.success(`Permanently deleted "${deleteProjectTarget.name}"`)
    setDeleteProjectTarget(null)
    await router.invalidate()
  }

  const handleRestoreTask = async (task: TaskWithProjectRecord) => {
    setBusyTaskId(task.id)
    const result = await updateTask(task.id, { archived: false })
    setBusyTaskId(null)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(`Restored ${task.taskKey}`)
    await reloadTasks(selectedProjectId)
  }

  const handleDeleteTaskConfirm = async () => {
    if (!deleteTaskTarget) return
    setDeletingTask(true)
    setDeleteTaskError(null)
    const result = await deleteTask(deleteTaskTarget.id)
    setDeletingTask(false)
    if (!result.success) {
      setDeleteTaskError(result.error)
      return
    }
    toast.success(`Permanently deleted ${deleteTaskTarget.taskKey}`)
    setDeleteTaskTarget(null)
    await reloadTasks(selectedProjectId)
  }

  return (
    <div className="space-y-6 py-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <RiArchiveLine className="size-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold tracking-tight">Archived</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Restore archived projects and tasks or permanently delete them.
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          if (val === 'projects' || val === 'tasks') setActiveTab(val)
        }}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="projects">Archived Projects</TabsTrigger>
          <TabsTrigger value="tasks">Archived Tasks</TabsTrigger>
        </TabsList>

        <TabsContent value="projects" className="space-y-4">
          {archivedProjects.length === 0 ? (
            <EmptyState message="No archived projects. Archived projects appear here and can be restored anytime." />
          ) : (
            <div className="divide-y rounded-md border bg-card">
              {archivedProjects.map((project) => {
                const isBusy = busyProjectId === project.id
                return (
                  <div
                    key={project.id}
                    data-testid={`archived-project-${project.id}`}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base" aria-hidden="true">
                          {project.emoji}
                        </span>
                        <span className="font-medium text-foreground">{project.name}</span>
                        <Badge variant="outline" className="font-mono text-xs">
                          {project.key}
                        </Badge>
                      </div>
                      {project.archivedAt ? (
                        <p className="text-xs text-muted-foreground">
                          Archived {formatRelativeTime(project.archivedAt)}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleRestoreProject(project)}
                        disabled={isBusy}
                      >
                        <RiRestartLine className="size-4" />
                        Restore
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          setDeleteProjectError(null)
                          setDeleteProjectTarget(project)
                        }}
                        disabled={isBusy}
                      >
                        <RiDeleteBinLine className="size-4" />
                        Delete permanently
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="tasks" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="archived-tasks-project-filter" className="text-xs font-medium">
                Filter by project
              </label>
              <select
                id="archived-tasks-project-filter"
                aria-label="Filter by project"
                value={selectedProjectId}
                onChange={(e) => handleProjectFilterChange(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="all">All projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.emoji} {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingTasks ? (
            <TableSkeleton />
          ) : archivedTasks.length === 0 ? (
            <EmptyState message="No archived tasks. Archived tasks appear here and return to their saved status column when restored." />
          ) : (
            <div className="divide-y rounded-md border bg-card">
              {archivedTasks.map((task) => {
                const isBusy = busyTaskId === task.id
                return (
                  <div
                    key={task.id}
                    data-testid={`archived-task-${task.id}`}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono text-xs">
                          {task.taskKey}
                        </Badge>
                        <span className="font-medium text-foreground">{task.title}</span>
                        <Badge variant="secondary" className="text-xs">
                          {TASK_STATUSES.find((item) => item.value === task.status)?.label ??
                            task.status}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>
                          {task.project.emoji} {task.project.name}
                        </span>
                        {task.archivedAt ? (
                          <span>• Archived {formatRelativeTime(task.archivedAt)}</span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleRestoreTask(task)}
                        disabled={isBusy}
                      >
                        <RiRestartLine className="size-4" />
                        Restore
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          setDeleteTaskError(null)
                          setDeleteTaskTarget(task)
                        }}
                        disabled={isBusy}
                      >
                        <RiDeleteBinLine className="size-4" />
                        Delete permanently
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={deleteProjectTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteProjectTarget(null)
        }}
        title="Delete project permanently"
        description={
          deleteProjectTarget
            ? `Permanently delete "${deleteProjectTarget.name}" (${deleteProjectTarget.key})? All tasks, subtasks, and milestones will be irreversibly removed and its project key will be freed.`
            : ''
        }
        confirmText="Delete permanently"
        onConfirm={() => void handleDeleteProjectConfirm()}
        error={deleteProjectError}
        loading={deletingProject}
      />

      <ConfirmDialog
        open={deleteTaskTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTaskTarget(null)
        }}
        title="Delete task permanently"
        description={
          deleteTaskTarget
            ? `Permanently delete ${deleteTaskTarget.taskKey} ("${deleteTaskTarget.title}")? This action cannot be undone.`
            : ''
        }
        confirmText="Delete permanently"
        onConfirm={() => void handleDeleteTaskConfirm()}
        error={deleteTaskError}
        loading={deletingTask}
      />
    </div>
  )
}

function ArchivedPage() {
  const { projectsPromise, archivedTasksPromise } = Route.useLoaderData()
  const combinedPromise = React.useMemo(
    () => Promise.all([projectsPromise, archivedTasksPromise]),
    [projectsPromise, archivedTasksPromise],
  )

  return (
    <Await promise={combinedPromise} fallback={<TableSkeleton />}>
      {([projects, archivedTasks]) => (
        <ArchivedContent projects={projects} initialArchivedTasks={archivedTasks} />
      )}
    </Await>
  )
}
