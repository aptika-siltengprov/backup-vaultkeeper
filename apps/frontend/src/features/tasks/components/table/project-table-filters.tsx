import type { TaskRecord } from '../../types/task'

export interface FilterOption<T extends string = string> {
  value: T
  label: string
}

export function buildEntityFilterOptions(
  tasks: TaskRecord[],
  getEntities: (task: TaskRecord) => Array<{ id: number; name: string }>,
  emptyOption: FilterOption,
): FilterOption[] {
  const seen = new Map<number, string>()
  for (const task of tasks) {
    for (const entity of getEntities(task)) {
      if (!seen.has(entity.id)) seen.set(entity.id, entity.name)
    }
  }
  const sorted = Array.from(seen.entries())
    .sort((a, b) => a[1].localeCompare(b[1], undefined, { sensitivity: 'base' }))
    .map(([id, name]) => ({ value: String(id), label: name }))
  return [emptyOption, ...sorted]
}
