import { ErrorState } from '@/components/shared/placeholder-states'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { fetchTask } from '@/services/fetch-task'
import type { TaskDetailRecord } from '@/types'
import { useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { TaskDetailView } from './task-detail-view'

interface TaskDetailSheetProps {
  projectId: string
  taskKey: string | undefined
  onClose: () => void
  onTaskUpdated?: (task: TaskDetailRecord) => void
  onTaskDeleted?: (taskKey: string) => void
}

export function TaskDetailSheet({
  projectId,
  taskKey,
  onClose,
  onTaskUpdated,
  onTaskDeleted,
}: TaskDetailSheetProps) {
  const router = useRouter()
  const [task, setTask] = React.useState<TaskDetailRecord | null>(null)
  const [prevTaskKey, setPrevTaskKey] = React.useState(taskKey)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  if (taskKey !== prevTaskKey) {
    setPrevTaskKey(taskKey)
    setTask(null)
    setError(null)
    setLoading(Boolean(taskKey))
  }

  const reloadTask = React.useCallback(async (key: string): Promise<TaskDetailRecord | null> => {
    try {
      const data = await fetchTask(key)
      setTask(data)
      setError(null)
      return data
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load task')
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    if (!taskKey) return
    const controller = new AbortController()
    fetchTask(taskKey, controller.signal)
      .then((data) => {
        setTask(data)
        setError(null)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Failed to load task')
        setLoading(false)
      })
    return () => controller.abort()
  }, [taskKey])

  const handleTaskUpdated = async () => {
    if (taskKey) {
      const updated = await reloadTask(taskKey)
      if (updated && onTaskUpdated) {
        onTaskUpdated(updated)
        return
      }
    }
    await router.invalidate()
  }

  const handleTaskDeleted = async () => {
    const deletedKey = taskKey
    onClose()
    if (deletedKey && onTaskDeleted) {
      onTaskDeleted(deletedKey)
      return
    }
    await router.invalidate()
  }

  return (
    <Sheet open={Boolean(taskKey)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto p-6 sm:max-w-xl">
        <SheetTitle className="sr-only">
          {task ? `${task.taskKey}: ${task.title}` : 'Task Detail'}
        </SheetTitle>
        <SheetDescription className="sr-only">Task details and properties</SheetDescription>

        {loading && !task ? (
          <div className="space-y-4 pt-4">
            <Skeleton className="h-5 w-20 rounded-none" />
            <Skeleton className="h-7 w-3/4 rounded-none" />
            <Skeleton className="h-32 w-full rounded-none" />
          </div>
        ) : error ? (
          <ErrorState message={error} className="pt-4" />
        ) : task && String(task.projectId) !== projectId ? (
          <ErrorState message="Task not found in this project (404)." className="pt-4" />
        ) : task ? (
          <TaskDetailView
            task={task}
            mode="panel"
            isProjectArchived={task.project.archivedAt !== null}
            onTaskUpdated={handleTaskUpdated}
            onTaskDeleted={handleTaskDeleted}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
