import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { TASK_LABEL_COLOR_CLASSES } from '@/lib/task-constants'
import { cn } from '@/lib/utils'
import { createTaskLabel } from '@/services/create-task-label'
import { deleteTaskLabel } from '@/services/delete-task-label'
import { fetchTaskLabels } from '@/services/fetch-task-labels'
import { updateTaskLabel } from '@/services/update-task-label'
import type { TaskLabelColor, TaskLabelRecord, TaskLabelSummary } from '@/types'
import { RiAddLine, RiCheckLine, RiDeleteBinLine, RiMoreFill } from '@remixicon/react'
import * as React from 'react'
import { toast } from 'sonner'

const LABEL_COLORS: TaskLabelColor[] = [
  'gray',
  'brown',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
  'red',
]

interface TaskLabelsPickerProps {
  selectedLabels: TaskLabelSummary[]
  readOnly: boolean
  onChangeLabelIds: (nextIds: number[]) => Promise<void>
  onGlobalLabelMutated?: () => Promise<void> | void
}

export function TaskLabelsPicker({
  selectedLabels,
  readOnly,
  onChangeLabelIds,
  onGlobalLabelMutated,
}: TaskLabelsPickerProps) {
  const [open, setOpen] = React.useState(false)
  const [allLabels, setAllLabels] = React.useState<TaskLabelRecord[]>([])
  const [search, setSearch] = React.useState('')
  const [managingId, setManagingId] = React.useState<number | null>(null)
  const [renameDraft, setRenameDraft] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const loadLabels = React.useCallback(async (signal?: AbortSignal) => {
    try {
      const list = await fetchTaskLabels(signal)
      setAllLabels(list)
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return
    }
  }, [])
  React.useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    fetchTaskLabels(controller.signal)
      .then((list) => setAllLabels(list))
      .catch(() => {})
    return () => controller.abort()
  }, [open])
  const selectedIds = new Set(selectedLabels.map((l) => l.id))
  const trimmedSearch = search.trim()
  const filteredLabels = trimmedSearch
    ? allLabels.filter((l) => l.name.toLowerCase().includes(trimmedSearch.toLowerCase()))
    : allLabels

  const hasExactMatch =
    trimmedSearch.length > 0 &&
    allLabels.some((l) => l.name.toLowerCase() === trimmedSearch.toLowerCase())

  const handleToggle = async (labelId: number) => {
    if (readOnly || busy) return
    const nextIds = selectedIds.has(labelId)
      ? selectedLabels.filter((l) => l.id !== labelId).map((l) => l.id)
      : [...selectedLabels.map((l) => l.id), labelId]
    await onChangeLabelIds(nextIds)
  }

  const handleCreateInline = async () => {
    if (!trimmedSearch || readOnly || busy) return
    setBusy(true)
    const result = await createTaskLabel({ name: trimmedSearch })
    setBusy(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    setSearch('')
    await loadLabels()
    if (!selectedIds.has(result.data.id)) {
      await onChangeLabelIds([...selectedLabels.map((l) => l.id), result.data.id])
    }
  }

  const handleRename = async (labelId: number) => {
    const trimmed = renameDraft.trim()
    if (!trimmed || busy) return
    setBusy(true)
    const result = await updateTaskLabel(labelId, { name: trimmed })
    setBusy(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    setManagingId(null)
    await loadLabels()
    await onGlobalLabelMutated?.()
  }

  const handleRecolor = async (labelId: number, color: TaskLabelColor) => {
    if (busy) return
    setBusy(true)
    const result = await updateTaskLabel(labelId, { color })
    setBusy(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    setManagingId(null)
    await loadLabels()
    await onGlobalLabelMutated?.()
  }

  const handleDelete = async (labelId: number) => {
    if (busy) return
    setBusy(true)
    const result = await deleteTaskLabel(labelId)
    setBusy(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    setManagingId(null)
    await loadLabels()
    await onGlobalLabelMutated?.()
  }

  const managedLabel = managingId !== null ? allLabels.find((l) => l.id === managingId) : null

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setManagingId(null)
          setSearch('')
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Labels"
          disabled={readOnly}
          className="h-auto min-h-7 flex-wrap justify-start gap-1 px-2 py-1 font-normal"
        >
          {selectedLabels.length > 0 ? (
            selectedLabels.map((label) => (
              <span
                key={label.id}
                className={cn(
                  'inline-flex items-center border px-1.5 py-0.5 text-[11px] font-medium',
                  TASK_LABEL_COLOR_CLASSES[label.color],
                )}
              >
                {label.name}
              </span>
            ))
          ) : (
            <span className="text-muted-foreground">None</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="Select labels" className="w-72 space-y-2 p-2">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search or create label..."
          className="h-7 text-xs"
        />

        <div className="max-h-48 space-y-0.5 overflow-y-auto">
          {filteredLabels.map((label) => {
            const checked = selectedIds.has(label.id)
            return (
              <div key={label.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleToggle(label.id)}
                  className="flex min-w-0 flex-1 items-center justify-between gap-2 px-1.5 py-1 text-left text-xs hover:bg-muted"
                >
                  <span
                    className={cn(
                      'inline-flex items-center truncate border px-1.5 py-0.5 text-[11px] font-medium',
                      TASK_LABEL_COLOR_CLASSES[label.color],
                    )}
                  >
                    {label.name}
                  </span>
                  {checked ? <RiCheckLine className="size-3.5 shrink-0" /> : null}
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Manage label ${label.name}`}
                  onClick={() => {
                    if (managingId === label.id) {
                      setManagingId(null)
                    } else {
                      setManagingId(label.id)
                      setRenameDraft(label.name)
                    }
                  }}
                >
                  <RiMoreFill />
                </Button>
              </div>
            )
          })}

          {trimmedSearch && !hasExactMatch ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreateInline()}
              className="flex w-full items-center gap-1.5 px-1.5 py-1.5 text-left text-xs text-primary hover:bg-muted"
            >
              <RiAddLine className="size-3.5" />
              <span>Create &quot;{trimmedSearch}&quot;</span>
            </button>
          ) : null}
        </div>

        {managedLabel ? (
          <div className="space-y-2 border-t pt-2">
            <div className="flex items-center gap-1">
              <Input
                aria-label="Rename label"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                className="h-7 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy || !renameDraft.trim()}
                onClick={() => void handleRename(managedLabel.id)}
                className="h-7 px-2"
              >
                Save label
              </Button>
            </div>

            <div className="flex flex-wrap gap-1">
              {LABEL_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Color ${color}`}
                  onClick={() => void handleRecolor(managedLabel.id, color)}
                  className={cn(
                    'border px-1.5 py-0.5 text-[10px] capitalize',
                    TASK_LABEL_COLOR_CLASSES[color],
                    managedLabel.color === color && 'ring-1 ring-ring',
                  )}
                >
                  {color}
                </button>
              ))}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void handleDelete(managedLabel.id)}
              className="h-7 w-full justify-start text-destructive hover:text-destructive"
            >
              <RiDeleteBinLine />
              Delete label
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
