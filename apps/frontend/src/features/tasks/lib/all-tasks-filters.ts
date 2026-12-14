import type { TaskWithProjectRecord } from '../types/task'

export type DueDateFilterMode = 'all' | 'selected_day' | 'no_due_date'

export interface AllTasksFilterState {
  search: string
  projectIds: string[]
  statuses: string[]
  types: string[]
  priorities: string[]
  labelIds: string[]
}

export function filterTasksByNonDateFilters(
  tasks: TaskWithProjectRecord[],
  filters: AllTasksFilterState,
): TaskWithProjectRecord[] {
  const q = filters.search.trim().toLowerCase()
  const projectSet = new Set(filters.projectIds)
  const statusSet = new Set(filters.statuses)
  const typeSet = new Set(filters.types)
  const prioritySet = new Set(filters.priorities)
  const labelSet = new Set(filters.labelIds)

  return tasks.filter((task) => {
    if (q) {
      const matchesKey = task.taskKey.toLowerCase().includes(q)
      const matchesTitle = task.title.toLowerCase().includes(q)
      if (!matchesKey && !matchesTitle) return false
    }
    if (projectSet.size > 0 && !projectSet.has(String(task.projectId))) return false
    if (statusSet.size > 0 && !statusSet.has(task.status)) return false
    if (typeSet.size > 0 && !typeSet.has(task.type)) return false
    if (prioritySet.size > 0 && !prioritySet.has(task.priority)) return false
    if (labelSet.size > 0) {
      const matchesUnlabeled = labelSet.has('unlabeled') && task.labels.length === 0
      const matchesLabel = task.labels.some((l) => labelSet.has(String(l.id)))
      if (!matchesUnlabeled && !matchesLabel) return false
    }
    return true
  })
}

export function applyDueDateFilter(
  tasks: TaskWithProjectRecord[],
  mode: DueDateFilterMode,
  selectedDate: string | null,
): TaskWithProjectRecord[] {
  if (mode === 'no_due_date') {
    return tasks.filter((task) => task.dueDate === null)
  }
  if (mode === 'selected_day' && selectedDate) {
    return tasks.filter((task) => task.dueDate === selectedDate)
  }
  return tasks
}
