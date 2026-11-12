import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { createSubtask } from '@/services/create-subtask'
import { deleteSubtask } from '@/services/delete-subtask'
import { updateSubtask } from '@/services/update-subtask'
import type { SubtaskRecord } from '@/types'
import { RiDeleteBinLine } from '@remixicon/react'
import * as React from 'react'
import { toast } from 'sonner'

interface TaskSubtasksProps {
  taskId: number
  subtasks: SubtaskRecord[]
  readOnly: boolean
  onChanged?: () => Promise<void> | void
}

export function TaskSubtasks({ taskId, subtasks, readOnly, onChanged }: TaskSubtasksProps) {
  const [newTitle, setNewTitle] = React.useState('')
  const [adding, setAdding] = React.useState(false)
  const [editingId, setEditingId] = React.useState<number | null>(null)
  const [editDraft, setEditDraft] = React.useState('')

  const completedCount = subtasks.filter((s) => s.isDone).length
  const totalCount = subtasks.length
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0

  const handleAdd = async () => {
    const trimmed = newTitle.trim()
    if (!trimmed || adding || readOnly) return
    setAdding(true)
    const result = await createSubtask(taskId, { title: trimmed })
    setAdding(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    setNewTitle('')
    await onChanged?.()
  }

  const handleToggle = async (subtask: SubtaskRecord) => {
    if (readOnly) return
    const result = await updateSubtask(subtask.id, { isDone: !subtask.isDone })
    if (!result.success) {
      toast.error(result.error)
      return
    }
    await onChanged?.()
  }

  const commitEdit = async (subtask: SubtaskRecord) => {
    setEditingId(null)
    const trimmed = editDraft.trim()
    if (!trimmed || trimmed === subtask.title) {
      setEditDraft('')
      return
    }
    const result = await updateSubtask(subtask.id, { title: trimmed })
    if (!result.success) {
      toast.error(result.error)
      return
    }
    await onChanged?.()
  }

  const handleDelete = async (subtask: SubtaskRecord) => {
    if (readOnly) return
    const result = await deleteSubtask(subtask.id)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    await onChanged?.()
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Subtasks
        </h2>
        <span className="font-mono text-xs text-muted-foreground">
          {completedCount}/{totalCount}
        </span>
      </div>

      {totalCount > 0 ? (
        <div className="h-1.5 w-full overflow-hidden bg-muted">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${pct}%` }}
            aria-hidden="true"
          />
        </div>
      ) : null}

      <div className="space-y-1">
        {subtasks.map((subtask) => (
          <div key={subtask.id} className="group flex items-center gap-2 py-1 text-xs">
            <input
              type="checkbox"
              aria-label={subtask.title}
              checked={subtask.isDone}
              disabled={readOnly}
              onChange={() => void handleToggle(subtask)}
              className="size-3.5 shrink-0 accent-primary"
            />

            {editingId === subtask.id ? (
              <Input
                aria-label="Edit subtask title"
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onBlur={() => void commitEdit(subtask)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void commitEdit(subtask)
                  } else if (e.key === 'Escape') {
                    setEditingId(null)
                    setEditDraft('')
                  }
                }}
                autoFocus
                className="h-7 flex-1 text-xs"
              />
            ) : readOnly ? (
              <span
                className={cn(
                  'min-w-0 flex-1 truncate',
                  subtask.isDone && 'text-muted-foreground line-through',
                )}
              >
                {subtask.title}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingId(subtask.id)
                  setEditDraft(subtask.title)
                }}
                className={cn(
                  'min-w-0 flex-1 truncate text-left hover:bg-muted/50',
                  subtask.isDone && 'text-muted-foreground line-through',
                )}
              >
                {subtask.title}
              </button>
            )}

            {!readOnly ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Delete subtask ${subtask.title}`}
                onClick={() => void handleDelete(subtask)}
                className="md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
              >
                <RiDeleteBinLine className="text-muted-foreground hover:text-destructive" />
              </Button>
            ) : null}
          </div>
        ))}
      </div>

      {!readOnly ? (
        <Input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void handleAdd()
            }
          }}
          placeholder="+ Add subtask..."
          disabled={adding}
          className="h-8 text-xs"
        />
      ) : null}
    </section>
  )
}
