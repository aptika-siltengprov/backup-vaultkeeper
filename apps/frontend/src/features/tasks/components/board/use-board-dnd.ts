import { reorderTasks } from '../../api/tasks-api'
import type { TaskRecord, TaskStatus } from '../../types/task'
import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useRef, useState } from 'react'
import { applyPositions, getInsertIndex, getSortedColumn, resolveOverTarget } from './board-utils'

interface UseBoardDndOptions {
  projectId: number
  displayedTasks: TaskRecord[]
  getCurrentTasks: () => TaskRecord[]
  getVisibleCount: (status: TaskStatus) => number
  ensureVisibleCount: (status: TaskStatus, count: number) => void
  commitOptimistic: (next: TaskRecord[]) => number
  clearOptimistic: () => void
  commitOrInvalidate: (version: number, nextTasks: TaskRecord[]) => void
  rollbackOptimistic: (version: number, error: string) => void
}

export function useBoardDnd({
  projectId,
  displayedTasks,
  getCurrentTasks,
  getVisibleCount,
  ensureVisibleCount,
  commitOptimistic,
  clearOptimistic,
  commitOrInvalidate,
  rollbackOptimistic,
}: UseBoardDndOptions) {
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null)
  const dragOriginStatusRef = useRef<TaskStatus | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const activeTask =
    activeTaskId !== null ? (displayedTasks.find((t) => t.id === activeTaskId) ?? null) : null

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
    const current = getCurrentTasks()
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
      clearOptimistic()
      return
    }

    const activeId = Number(active.id)
    const current = getCurrentTasks()
    const activeItem = current.find((t) => t.id === activeId)
    if (!activeItem) {
      clearOptimistic()
      return
    }

    const resolved = resolveOverTarget(over, current)
    const targetStatus = resolved?.targetStatus ?? activeItem.status
    const overItem = resolved?.overItem

    let reorderedTargetIds: number[]
    let droppedIndex: number | null = null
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
      if (originStatus !== targetStatus) {
        droppedIndex = reorderedTargetIds.indexOf(activeId)
      }
    } else {
      const targetCol = getSortedColumn(current, targetStatus, activeId)
      const insertAt = getInsertIndex(targetCol, overItem, getVisibleCount(targetStatus))
      reorderedTargetIds = targetCol.map((t) => t.id)
      reorderedTargetIds.splice(insertAt, 0, activeId)
      droppedIndex = insertAt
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

    if (droppedIndex !== null && droppedIndex >= getVisibleCount(targetStatus)) {
      ensureVisibleCount(targetStatus, droppedIndex + 1)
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

  return {
    sensors,
    activeTask,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
  }
}
