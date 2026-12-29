import { TASK_STATUSES } from '@/lib/task-constants'
import { archiveDoneTasks, reorderTasks, updateTask } from '../../api/tasks-api'
import type { TaskRecord, TaskStatus } from '../../types/task'
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useRouter } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { TaskBoardCard } from '../tasks/task-board-card'
import { BoardColumn } from './board-column'
import { BoardColumnLimitToolbar } from './board-column-limit-toolbar'
import { applyPositions, getInsertIndex, getSortedColumn, resolveOverTarget } from './board-utils'
import { useBoardColumnLimit } from './use-board-column-limit'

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
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null)
  const dragOriginStatusRef = useRef<TaskStatus | null>(null)
  const optimisticVersionRef = useRef(0)

  const {
    columnLimit,
    getVisibleCount,
    handleLimitChange,
    handleShowMore,
    handleShowLess,
    expandColumnForCount,
  } = useBoardColumnLimit(projectId)

  const commitOptimistic = (next: TaskRecord[] | ((prev: TaskRecord[] | null) => TaskRecord[])) => {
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

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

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

  const activeTask =
    activeTaskId !== null ? (displayedTasks.find((t) => t.id === activeTaskId) ?? null) : null

  const handleTaskCreated = (created: TaskRecord) => {
    const nextTasks = [...(optimisticTasks ?? tasks), created]
    const nextColCount = nextTasks.filter((t) => t.status === created.status).length
    expandColumnForCount(created.status, nextColCount)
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

  const handleDragStart = (event: DragStartEvent) => {
    const taskId = Number(event.active.id)
    const task = displayedTasks.find((t) => t.id === taskId)
    setActiveTaskId(taskId)
    dragOriginStatusRef.current = task ? task.status : null
  }

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event
    if (!over) return

    const activeId = Number(active.id)

    const current = optimisticTasks ?? tasks
    const activeItem = current.find((t) => t.id === activeId)
    if (!activeItem) return

    const resolved = resolveOverTarget(over, current)
    if (!resolved || activeItem.status === resolved.targetStatus) return
    const { targetStatus, overItem } = resolved

    const sourceCol = getSortedColumn(current, activeItem.status, activeId)
    const targetCol = getSortedColumn(current, targetStatus, activeId)

    const insertAt = getInsertIndex(targetCol, overItem, getVisibleCount(targetStatus))
    targetCol.splice(insertAt, 0, { ...activeItem, status: targetStatus })

    const updatedPositions = new Map<number, { status: TaskStatus; position: number }>()
    sourceCol.forEach((t, idx) => updatedPositions.set(t.id, { status: t.status, position: idx }))
    targetCol.forEach((t, idx) =>
      updatedPositions.set(t.id, { status: targetStatus, position: idx }),
    )

    commitOptimistic(applyPositions(current, updatedPositions))
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    const originStatus = dragOriginStatusRef.current
    setActiveTaskId(null)
    dragOriginStatusRef.current = null

    if (!over || !originStatus) {
      setOptimisticTasks(null)
      return
    }

    const activeId = Number(active.id)
    const current = optimisticTasks ?? tasks
    const activeItem = current.find((t) => t.id === activeId)
    if (!activeItem) {
      setOptimisticTasks(null)
      return
    }

    const resolved = resolveOverTarget(over, current)
    const targetStatus = resolved?.targetStatus ?? activeItem.status
    const overItem = resolved?.overItem

    let reorderedTargetIds: number[]
    if (activeItem.status === targetStatus) {
      const targetCol = getSortedColumn(current, targetStatus)
      reorderedTargetIds = targetCol.map((t) => t.id)
      if (overItem && activeItem.id !== overItem.id) {
        const oldIndex = reorderedTargetIds.indexOf(activeItem.id)
        const newIndex = reorderedTargetIds.indexOf(overItem.id)
        if (oldIndex !== -1 && newIndex !== -1) {
          reorderedTargetIds = arrayMove(reorderedTargetIds, oldIndex, newIndex)
        }
      }
    } else {
      const targetCol = getSortedColumn(current, targetStatus, activeId)
      const insertAt = getInsertIndex(targetCol, overItem, getVisibleCount(targetStatus))
      reorderedTargetIds = targetCol.map((t) => t.id)
      reorderedTargetIds.splice(insertAt, 0, activeId)
    }

    const sourceIds =
      originStatus !== targetStatus
        ? getSortedColumn(current, originStatus, activeId).map((t) => t.id)
        : undefined

    const positionMap = new Map<number, { status: TaskStatus; position: number }>()
    reorderedTargetIds.forEach((id, idx) =>
      positionMap.set(id, { status: targetStatus, position: idx }),
    )
    if (sourceIds) {
      sourceIds.forEach((id, idx) => positionMap.set(id, { status: originStatus, position: idx }))
    }

    const nextTasks = applyPositions(current, positionMap)
    const version = commitOptimistic(nextTasks)

    const result = await reorderTasks(projectId, {
      status: targetStatus,
      taskIds: reorderedTargetIds,
      ...(originStatus !== targetStatus
        ? { sourceStatus: originStatus, sourceTaskIds: sourceIds }
        : {}),
    })

    if (!result.success) {
      rollbackOptimistic(version, result.error)
      return
    }

    commitOrInvalidate(version, nextTasks)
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
