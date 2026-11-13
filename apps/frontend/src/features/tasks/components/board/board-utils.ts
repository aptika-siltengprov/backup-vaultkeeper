import type { TaskRecord, TaskStatus } from '../../types/task'
import type { Over } from '@dnd-kit/core'

export function getColumnId(status: TaskStatus): string {
  return `column-${status}`
}

export function resolveOverTarget(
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

export function getSortedColumn(
  tasks: TaskRecord[],
  status: TaskStatus,
  excludeId?: number,
): TaskRecord[] {
  return tasks
    .filter((t) => t.status === status && t.id !== excludeId)
    .sort((a, b) => a.position - b.position)
}

export function applyPositions(
  tasks: TaskRecord[],
  positionMap: Map<number, { status: TaskStatus; position: number }>,
): TaskRecord[] {
  return tasks.map((t) => {
    const next = positionMap.get(t.id)
    return next ? { ...t, status: next.status, position: next.position } : t
  })
}

export function getInsertIndex(col: TaskRecord[], overItem: TaskRecord | undefined): number {
  if (!overItem) return col.length
  const idx = col.findIndex((t) => t.id === overItem.id)
  return idx >= 0 ? idx : col.length
}
