import type { TaskRecord, TaskStatus } from '../../types/task'
import type { Over } from '@dnd-kit/core'

export type BoardColumnLimit = 10 | 20 | 50 | 'all'

export const BOARD_COLUMN_LIMIT_OPTIONS: readonly BoardColumnLimit[] = [10, 20, 50, 'all']
export const BOARD_COLUMN_LIMIT_STORAGE_KEY = 'project-board:column-limit'

export function readStoredColumnLimit(): BoardColumnLimit {
  try {
    const raw = localStorage.getItem(BOARD_COLUMN_LIMIT_STORAGE_KEY)
    const match = BOARD_COLUMN_LIMIT_OPTIONS.find((option) => String(option) === raw)
    return match ?? 10
  } catch {
    return 10
  }
}

export function writeStoredColumnLimit(limit: BoardColumnLimit): void {
  try {
    localStorage.setItem(BOARD_COLUMN_LIMIT_STORAGE_KEY, String(limit))
  } catch {
    // ignore storage errors
  }
}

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

export function getShowMoreStep(stepSize: BoardColumnLimit, remaining: number): number {
  if (stepSize === 'all' || remaining <= 0) return 0
  return Math.min(stepSize, remaining)
}

export function getInsertIndex(
  col: TaskRecord[],
  overItem: TaskRecord | undefined,
  visibleCount: number,
): number {
  if (!overItem) {
    return Math.min(visibleCount, col.length)
  }
  const idx = col.findIndex((t) => t.id === overItem.id)
  return idx >= 0 ? idx : col.length
}
