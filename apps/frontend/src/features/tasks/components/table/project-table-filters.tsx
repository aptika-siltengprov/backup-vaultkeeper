import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { TaskRecord } from '../../types/task'

export interface FilterOption<T extends string = string> {
  value: T
  label: string
}

export function FilterMultiSelect<T extends string>({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string
  options: FilterOption<T>[]
  selected: Set<T>
  onToggle: (value: T) => void
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={selected.size > 0 ? 'secondary' : 'outline'}
          size="sm"
          className="h-8 gap-1.5 rounded-none text-xs"
        >
          <span>{label}</span>
          {selected.size > 0 && (
            <Badge variant="outline" className="rounded-none px-1 py-0 text-[10px]">
              {selected.size}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-52 rounded-none p-2">
        <div className="max-h-60 space-y-1 overflow-y-auto">
          {options.map((opt) => (
            <label
              key={opt.value}
              className="flex cursor-pointer items-center gap-2 px-1.5 py-1 text-xs hover:bg-muted/60"
            >
              <input
                type="checkbox"
                checked={selected.has(opt.value)}
                onChange={() => onToggle(opt.value)}
                className="size-3.5 accent-primary"
              />
              <span className="truncate">{opt.label}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function toggleSetValue<T extends string>(prev: Set<T>, value: T): Set<T> {
  const next = new Set(prev)
  if (next.has(value)) {
    next.delete(value)
  } else {
    next.add(value)
  }
  return next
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
