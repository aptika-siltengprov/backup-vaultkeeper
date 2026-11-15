import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { deleteProject } from '../../api/projects-api'
import { deleteTask, fetchArchivedTasks, updateTask } from '../../api/tasks-api'
import { updateProject } from '../../api/projects-api'
import type { Project, TaskWithProjectRecord } from '../../types'
import { ArchivedProjectsTab } from './archived-projects-tab'
import { ArchivedTasksTab } from './archived-tasks-tab'

export interface ArchivedContentProps {
  projects: Project[]
  initialArchivedTasks: TaskWithProjectRecord[]
}

export function ArchivedContent({ projects, initialArchivedTasks }: ArchivedContentProps) {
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
    <PageWrapper>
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

        <TabsContent value="projects">
          <ArchivedProjectsTab
            projects={archivedProjects}
            busyProjectId={busyProjectId}
            onRestore={(p) => void handleRestoreProject(p)}
            onRequestDelete={(p) => {
              setDeleteProjectError(null)
              setDeleteProjectTarget(p)
            }}
          />
        </TabsContent>

        <TabsContent value="tasks">
          <ArchivedTasksTab
            projects={projects}
            tasks={archivedTasks}
            loadingTasks={loadingTasks}
            selectedProjectId={selectedProjectId}
            busyTaskId={busyTaskId}
            onFilterChange={handleProjectFilterChange}
            onRestore={(t) => void handleRestoreTask(t)}
            onRequestDelete={(t) => {
              setDeleteTaskError(null)
              setDeleteTaskTarget(t)
            }}
          />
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
    </PageWrapper>
  )
}
