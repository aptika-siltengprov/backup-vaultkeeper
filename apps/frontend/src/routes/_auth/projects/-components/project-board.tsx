import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TASK_STATUSES } from '@/lib/task-constants'
import { archiveDoneTasks } from '@/services/archive-done-tasks'
import { createTask } from '@/services/create-task'
import { reorderTasks } from '@/services/reorder-tasks'
import { updateTask } from '@/services/update-task'
import type { TaskRecord, TaskStatus } from '@/types'
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type Over,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { RiArchiveLine } from '@remixicon/react'
import { useRouter } from '@tanstack/react-router'
import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { TaskBoardCard } from './task-board-card'

interface ProjectBoardProps {
  projectId: number
  tasks: TaskRecord[]
  isArchived?: boolean
  onSelectTask?: (task: TaskRecord) => void
  onTasksChange?: (tasks: TaskRecord[]) => void
}

function getColumnId(status: TaskStatus): string {
  return `column-${status}`
}

function resolveOverTarget(
  over: Over,
  current: TaskRecord[],
): { targetStatus: TaskStatus; overItem?: TaskRecord } | null {
  const data = over.data.current as { type?: string; status?: TaskStatus } | undefined
  if (data?.type === 'column' && data.status) {
    return { targetStatus: data.status }
  }
  const overItem = current.find((t) => t.id === Number(over.id))
  if (overItem) {
    return { targetStatus: overItem.status, overItem }
  }
  return null
}

function getSortedColumn(
  tasks: TaskRecord[],
  status: TaskStatus,
  excludeId?: number,
): TaskRecord[] {
  return tasks
    .filter((t) => t.status === status && t.id !== excludeId)
    .sort((a, b) => a.position - b.position)
}

function applyPositions(
  tasks: TaskRecord[],
  positionMap: Map<number, { status: TaskStatus; position: number }>,
): TaskRecord[] {
  return tasks.map((t) => {
    const next = positionMap.get(t.id)
    return next ? { ...t, status: next.status, position: next.position } : t
  })
}

function getInsertIndex(col: TaskRecord[], overItem: TaskRecord | undefined): number {
  if (!overItem) return col.length
  const idx = col.findIndex((t) => t.id === overItem.id)
  return idx >= 0 ? idx : col.length
}

function ColumnQuickAdd({
  projectId,
  status,
  label,
  onCreated,
}: {
  projectId: number
  status: TaskStatus
  label: string
  onCreated: (task: TaskRecord) => void
}) {
  const [title, setTitle] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed || isSubmitting) return

    setIsSubmitting(true)
    const result = await createTask(projectId, { title: trimmed, status })
    setIsSubmitting(false)

    if (!result.success) {
      toast.error(result.error)
      return
    }

    setTitle('')
    onCreated(result.data)
  }

  return (
    <form onSubmit={handleSubmit} className="mt-2 pt-1">
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="+ Add task"
        aria-label={`Add task to ${label}`}
        disabled={isSubmitting}
        className="h-8 border-dashed bg-background/60 text-xs placeholder:text-muted-foreground/80"
      />
    </form>
  )
}

function BoardColumn({
  projectId,
  status,
  label,
  columnTasks,
  isArchived,
  onSelectTask,
  onStatusChange,
  onTaskCreated,
  onArchiveDone,
}: {
  projectId: number
  status: TaskStatus
  label: string
  columnTasks: TaskRecord[]
  isArchived: boolean
  onSelectTask?: (task: TaskRecord) => void
  onStatusChange: (task: TaskRecord, nextStatus: TaskStatus) => void
  onTaskCreated: (task: TaskRecord) => void
  onArchiveDone?: () => void
}) {
  const { setNodeRef } = useDroppable({
    id: getColumnId(status),
    data: { type: 'column', status },
    disabled: isArchived,
  })

  return (
    <section
      ref={setNodeRef}
      data-testid={`board-column-${status}`}
      aria-label={label}
      className="flex min-h-[420px] w-72 shrink-0 flex-col border bg-muted/30 p-2.5 lg:min-w-[230px] lg:flex-1"
    >
      <header className="mb-2.5 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-foreground uppercase">{label}</h3>
          <span className="font-mono text-xs text-muted-foreground">{columnTasks.length}</span>
        </div>
        {status === 'done' && columnTasks.length > 0 && !isArchived && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onArchiveDone}
            className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <RiArchiveLine className="mr-1 size-3" aria-hidden="true" />
            Archive all Done
          </Button>
        )}
      </header>

      <SortableContext items={columnTasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-2">
          {columnTasks.map((task) => (
            <TaskBoardCard
              key={task.id}
              task={task}
              isArchived={isArchived}
              onClick={onSelectTask}
              onStatusChange={onStatusChange}
            />
          ))}
        </div>
      </SortableContext>

      {!isArchived && (
        <ColumnQuickAdd
          projectId={projectId}
          status={status}
          label={label}
          onCreated={onTaskCreated}
        />
      )}
    </section>
  )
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

    const insertAt = getInsertIndex(targetCol, overItem)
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
      const insertAt = getInsertIndex(targetCol, overItem)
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
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="flex gap-4 overflow-x-auto pb-4">
        {TASK_STATUSES.map(({ value, label }) => (
          <BoardColumn
            key={value}
            projectId={projectId}
            status={value}
            label={label}
            columnTasks={tasksByStatus.get(value) ?? []}
            isArchived={isArchived}
            onSelectTask={onSelectTask}
            onStatusChange={handleStatusChange}
            onTaskCreated={handleTaskCreated}
            onArchiveDone={value === 'done' ? handleArchiveDone : undefined}
          />
        ))}
      </div>

      <DragOverlay>{activeTask ? <TaskBoardCard task={activeTask} isOverlay /> : null}</DragOverlay>
    </DndContext>
  )
}
