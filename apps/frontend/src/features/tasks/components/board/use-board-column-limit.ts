import type { TaskStatus } from '../../types/task'
import { useState } from 'react'
import { readStoredColumnLimit, writeStoredColumnLimit, type BoardColumnLimit } from './board-utils'

interface ExpansionState {
  projectId: number
  counts: Partial<Record<TaskStatus, number>>
}

function getProjectCounts(
  state: ExpansionState,
  projectId: number,
): Partial<Record<TaskStatus, number>> {
  return state.projectId === projectId ? state.counts : {}
}

export function useBoardColumnLimit(projectId: number) {
  const [columnLimit, setColumnLimit] = useState<BoardColumnLimit>(readStoredColumnLimit)
  const [expansionState, setExpansionState] = useState<ExpansionState>({
    projectId,
    counts: {},
  })

  const expandedCounts = getProjectCounts(expansionState, projectId)

  const handleLimitChange = (next: BoardColumnLimit) => {
    setColumnLimit(next)
    setExpansionState({ projectId, counts: {} })
    writeStoredColumnLimit(next)
  }

  const getVisibleCount = (status: TaskStatus) =>
    columnLimit === 'all' ? Number.POSITIVE_INFINITY : (expandedCounts[status] ?? columnLimit)

  const handleShowMore = (status: TaskStatus, total: number) => {
    if (columnLimit === 'all') return
    setExpansionState((prev) => {
      const counts = getProjectCounts(prev, projectId)
      const current = counts[status] ?? columnLimit
      const remaining = total - current
      const step = Math.min(columnLimit, remaining)
      return {
        projectId,
        counts: { ...counts, [status]: current + Math.max(0, step) },
      }
    })
  }

  const handleShowLess = (status: TaskStatus) => {
    setExpansionState((prev) => {
      const counts = getProjectCounts(prev, projectId)
      if (!(status in counts)) return prev
      const nextCounts = { ...counts }
      delete nextCounts[status]
      return { projectId, counts: nextCounts }
    })
  }

  const expandColumnForCount = (status: TaskStatus, count: number) => {
    if (columnLimit === 'all') return
    setExpansionState((prev) => {
      const counts = getProjectCounts(prev, projectId)
      const currentVisible = counts[status] ?? columnLimit
      if (count <= currentVisible) return prev
      return {
        projectId,
        counts: { ...counts, [status]: count },
      }
    })
  }

  return {
    columnLimit,
    getVisibleCount,
    handleLimitChange,
    handleShowMore,
    handleShowLess,
    expandColumnForCount,
  }
}
