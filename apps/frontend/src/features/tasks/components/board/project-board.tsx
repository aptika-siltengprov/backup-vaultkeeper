import { TASK_STATUSES } from '@/lib/task-constants'
import { archiveDoneTasks, updateTask } from '../../api/tasks-api'
import type { TaskRecord, TaskStatus } from '../../types/task'
import { closestCorners, DndContext, DragOverlay } from '@dnd-kit/core'
import { useRouter } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { TaskBoardCard } from '../tasks/task-board-card'
import { BoardColumn } from './board-column'
import { BoardColumnLimitToolbar } from './board-column-limit-toolbar'
import { useBoardColumnLimit } from './use-board-column-limit'
import { useBoardDnd } from './use-board-dnd'

interface ProjectBoardProps {
  projectId: number
  tasks: TaskRecord[]
  isArchived?: boolean
  onSelectTask?: (task: TaskRecord) => void
  onTasksChange?: (tasks: TaskRecord[]) => void
}

export function ProjectBoard({
  projectId,
  tasks,
  isArchived = false,
  onSelectTask,
  onTasksChange,
}: ProjectBoardProps) {
  const router = useRouter()
  const [optimisticTasks, setOptimisticTasks] = useState<TaskRecord[] | null>(null)
  const optimisticVersionRef = useRef(0)

  const {
    columnLimit,
    getVisibleCount,
    handleLimitChange,
    handleShowMore,
    handleShowLess,
    ensureVisibleCount,
  } = useBoardColumnLimit(projectId)

  const commitOptimistic = (next: TaskRecord[]) => {
    optimisticVersionRef.current += 1
    setOptimisticTasks(next)
    return optimisticVersionRef.current
  }

  const commitOrInvalidate = (version: number, nextTasks: TaskRecord[]) => {
    if (onTasksChange) {
      if (optimisticVersionRef.current === version) {
        onTasksChange(nextTasks)
        setOptimisticTasks(null)
      }
      return
    }
    void router.invalidate().then(() => {
      if (optimisticVersionRef.current === version) {
        setOptimisticTasks(null)
      }
    })
  }

  const rollbackOptimistic = (version: number, error: string) => {
    if (optimisticVersionRef.current === version) {
      setOptimisticTasks(null)
    }
    toast.error(error)
  }

  const displayedTasks = optimisticTasks ?? tasks

  const { sensors, activeTask, handleDragStart, handleDragOver, handleDragEnd } = useBoardDnd({
    projectId,
    displayedTasks,
    getCurrentTasks: () => optimisticTasks ?? tasks,
    getVisibleCount,
    ensureVisibleCount,
    commitOptimistic,
    clearOptimistic: () => setOptimisticTasks(null),
    commitOrInvalidate,
    rollbackOptimistic,
  })

  const tasksByStatus = new Map<TaskStatus, TaskRecord[]>()
  for (const { value } of TASK_STATUSES) {
    tasksByStatus.set(value, [])
  }
  for (const task of displayedTasks) {
    const list = tasksByStatus.get(task.status)
    if (list) list.push(task)
  }
  for (const list of tasksByStatus.values()) {
    list.sort((a, b) => a.position - b.position)
  }

  const handleTaskCreated = (created: TaskRecord) => {
    const nextTasks = [...(optimisticTasks ?? tasks), created]
    const nextColCount = nextTasks.filter((t) => t.status === created.status).length
    ensureVisibleCount(created.status, nextColCount)
    const version = commitOptimistic(nextTasks)
    commitOrInvalidate(version, nextTasks)
  }

  const handleStatusChange = async (task: TaskRecord, nextStatus: TaskStatus) => {
    if (task.status === nextStatus) return
    const current = optimisticTasks ?? tasks
    const targetCol = current.filter((t) => t.status === nextStatus)
    const nextPos = targetCol.length > 0 ? Math.max(...targetCol.map((t) => t.position)) + 1 : 0

    const optimisticNext = current.map((t) =>
      t.id === task.id ? { ...t, status: nextStatus, position: nextPos } : t,
    )
    const version = commitOptimistic(optimisticNext)

    const result = await updateTask(task.id, { status: nextStatus })
    if (!result.success) {
      rollbackOptimistic(version, result.error)
      return
    }
    const committed = current.map((t) => (t.id === task.id ? result.data : t))
    commitOrInvalidate(version, committed)
  }

  const handleArchiveDone = async () => {
    const current = optimisticTasks ?? tasks
    const nextTasks = current.filter((t) => t.status !== 'done')
    const version = commitOptimistic(nextTasks)

    const result = await archiveDoneTasks(projectId)
    if (!result.success) {
      rollbackOptimistic(version, result.error)
      return
    }

    toast.success(
      `Archived ${result.archivedCount} done ${result.archivedCount === 1 ? 'task' : 'tasks'}`,
    )
    commitOrInvalidate(version, nextTasks)
  }

  return (
    <div className="space-y-3">
      <BoardColumnLimitToolbar columnLimit={columnLimit} onChange={handleLimitChange} />

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-4">
          {TASK_STATUSES.map(({ value, label }) => {
            const columnTasks = tasksByStatus.get(value) ?? []
            return (
              <BoardColumn
                key={value}
                projectId={projectId}
                status={value}
                label={label}
                columnTasks={columnTasks}
                visibleCount={getVisibleCount(value)}
                stepSize={columnLimit}
                isArchived={isArchived}
                onSelectTask={onSelectTask}
                onStatusChange={handleStatusChange}
                onTaskCreated={handleTaskCreated}
                onShowMore={() => handleShowMore(value, columnTasks.length)}
                onShowLess={() => handleShowLess(value)}
                onArchiveDone={value === 'done' ? handleArchiveDone : undefined}
              />
            )
          })}
        </div>

        <DragOverlay>
          {activeTask ? <TaskBoardCard task={activeTask} isOverlay /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  )
}
