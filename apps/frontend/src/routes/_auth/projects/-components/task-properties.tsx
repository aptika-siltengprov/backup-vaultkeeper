import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { TASK_PRIORITY_LABELS, TASK_STATUSES, TASK_TYPE_LABELS } from '@/lib/task-constants'
import { createMilestone } from '@/services/create-milestone'
import { fetchProjectMilestones } from '@/services/fetch-project-milestones'
import { updateTask } from '@/services/update-task'
import type {
  MilestoneWithCounts,
  TaskDetailRecord,
  TaskPriority,
  TaskStatus,
  TaskType,
} from '@/types'
import {
  RiAddLine,
  RiCheckLine,
  RiCloseLine,
  RiEditLine,
  RiExternalLinkLine,
  RiFileCopyLine,
} from '@remixicon/react'
import * as React from 'react'
import { TaskLabelsPicker } from './task-labels-picker'
import { toast } from 'sonner'

interface TaskPropertiesProps {
  task: TaskDetailRecord
  readOnly: boolean
  onTaskUpdated?: () => Promise<void> | void
}

const PRIORITIES: TaskPriority[] = ['none', 'low', 'medium', 'high']
const TYPES: TaskType[] = ['feature', 'bug', 'chore']

export function TaskProperties({ task, readOnly, onTaskUpdated }: TaskPropertiesProps) {
  const [milestones, setMilestones] = React.useState<MilestoneWithCounts[]>([])
  const [milestoneOpen, setMilestoneOpen] = React.useState(false)
  const [newMilestoneName, setNewMilestoneName] = React.useState('')
  const [creatingMilestone, setCreatingMilestone] = React.useState(false)
  const [editingLink, setEditingLink] = React.useState(false)
  const [linkDraft, setLinkDraft] = React.useState(task.link)
  const [prevLink, setPrevLink] = React.useState(task.link)

  if (task.link !== prevLink) {
    setPrevLink(task.link)
    setLinkDraft(task.link)
  }

  const commitLinkEdit = async () => {
    setEditingLink(false)
    const trimmed = linkDraft.trim()
    if (trimmed === task.link) {
      setLinkDraft(task.link)
      return
    }
    await patchTask({ link: trimmed })
  }

  const handleCopyLink = async () => {
    if (!task.link) return
    try {
      await navigator.clipboard.writeText(task.link)
      toast.success('Copied to clipboard')
    } catch {
      toast.error('Failed to copy')
    }
  }

  const loadMilestones = React.useCallback(
    async (signal?: AbortSignal) => {
      try {
        const list = await fetchProjectMilestones(task.projectId, signal)
        setMilestones(list)
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return
      }
    },
    [task.projectId],
  )

  React.useEffect(() => {
    const controller = new AbortController()
    fetchProjectMilestones(task.projectId, controller.signal)
      .then((list) => setMilestones(list))
      .catch(() => {})
    return () => controller.abort()
  }, [task.projectId])
  const patchTask = async (patch: Parameters<typeof updateTask>[1]) => {
    if (readOnly) return
    const result = await updateTask(task.id, patch)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    await onTaskUpdated?.()
  }

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newMilestoneName.trim()
    if (!trimmed || creatingMilestone || readOnly) return
    setCreatingMilestone(true)
    const result = await createMilestone(task.projectId, { name: trimmed })
    setCreatingMilestone(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    setNewMilestoneName('')
    await loadMilestones()
    await patchTask({ milestoneId: result.data.id })
    setMilestoneOpen(false)
  }

  const openMilestones = milestones.filter((m) => m.state === 'open')

  return (
    <div className="grid grid-cols-[110px_1fr] items-center gap-x-3 gap-y-2 border-y border-border/60 py-3 text-xs">
      <span className="text-muted-foreground">Status</span>
      <div>
        <select
          aria-label="Task status"
          value={task.status}
          disabled={readOnly}
          onChange={(e) => void patchTask({ status: e.target.value as TaskStatus })}
          className="h-7 rounded-none border border-transparent bg-transparent px-2 text-xs font-medium hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
        >
          {TASK_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <span className="text-muted-foreground">Priority</span>
      <div>
        <select
          aria-label="Task priority"
          value={task.priority}
          disabled={readOnly}
          onChange={(e) => void patchTask({ priority: e.target.value as TaskPriority })}
          className="h-7 rounded-none border border-transparent bg-transparent px-2 text-xs font-medium hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
        >
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {TASK_PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
      </div>

      <span className="text-muted-foreground">Type</span>
      <div>
        <select
          aria-label="Task type"
          value={task.type}
          disabled={readOnly}
          onChange={(e) => void patchTask({ type: e.target.value as TaskType })}
          className="h-7 rounded-none border border-transparent bg-transparent px-2 text-xs font-medium hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {TASK_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      <span className="text-muted-foreground">Due date</span>
      <div className="flex items-center gap-1">
        <input
          type="date"
          aria-label="Due date"
          value={task.dueDate ?? ''}
          disabled={readOnly}
          onChange={(e) => void patchTask({ dueDate: e.target.value ? e.target.value : null })}
          className="h-7 rounded-none border border-transparent bg-transparent px-2 text-xs hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
        />
        {task.dueDate && !readOnly ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Clear due date"
            onClick={() => void patchTask({ dueDate: null })}
          >
            <RiCloseLine />
          </Button>
        ) : null}
      </div>

      <span className="text-muted-foreground">Milestone</span>
      <div>
        <Popover open={milestoneOpen} onOpenChange={setMilestoneOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Milestone"
              disabled={readOnly}
              className="h-7 justify-start px-2 font-normal"
            >
              {task.milestone ? (
                <span className="inline-flex items-center gap-1.5">
                  <span>{task.milestone.name}</span>
                  {task.milestone.state === 'closed' ? (
                    <Badge variant="secondary" className="text-[10px]">
                      closed
                    </Badge>
                  ) : null}
                </span>
              ) : (
                <span className="text-muted-foreground">None</span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            aria-label="Select milestone"
            className="w-64 space-y-2 p-2"
          >
            <div className="max-h-48 space-y-0.5 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setMilestoneOpen(false)
                  void patchTask({ milestoneId: null })
                }}
                className="flex w-full items-center justify-between px-2 py-1.5 text-left text-xs hover:bg-muted"
              >
                <span className="text-muted-foreground">No milestone</span>
                {task.milestoneId === null ? <RiCheckLine className="size-3.5" /> : null}
              </button>
              {openMilestones.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMilestoneOpen(false)
                    void patchTask({ milestoneId: m.id })
                  }}
                  className="flex w-full items-center justify-between px-2 py-1.5 text-left text-xs hover:bg-muted"
                >
                  <span className="truncate">{m.name}</span>
                  {task.milestoneId === m.id ? <RiCheckLine className="size-3.5 shrink-0" /> : null}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => void handleCreateMilestone(e)}
              className="flex items-center gap-1 border-t pt-2"
            >
              <Input
                value={newMilestoneName}
                onChange={(e) => setNewMilestoneName(e.target.value)}
                placeholder="New milestone name"
                className="h-7 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={!newMilestoneName.trim() || creatingMilestone}
                aria-label="Create milestone"
                className="h-7 shrink-0 px-2"
              >
                <RiAddLine className="size-3.5" />
                Create milestone
              </Button>
            </form>
          </PopoverContent>
        </Popover>
      </div>

      <span className="text-muted-foreground">Labels</span>
      <div>
        <TaskLabelsPicker
          selectedLabels={task.labels}
          readOnly={readOnly}
          onChangeLabelIds={(labelIds) => patchTask({ labelIds })}
          onGlobalLabelMutated={onTaskUpdated}
        />
      </div>

      <span className="text-muted-foreground">Link</span>
      <div className="flex min-w-0 items-center gap-1.5">
        {editingLink ? (
          <Input
            aria-label="Task link"
            value={linkDraft}
            onChange={(e) => setLinkDraft(e.target.value)}
            onBlur={() => void commitLinkEdit()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void commitLinkEdit()
              } else if (e.key === 'Escape') {
                setLinkDraft(task.link)
                setEditingLink(false)
              }
            }}
            placeholder="https://... or branch / PR ref"
            autoFocus
            className="h-7 text-xs"
          />
        ) : (
          <>
            {task.link ? (
              task.link.startsWith('http://') || task.link.startsWith('https://') ? (
                <a
                  href={task.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-w-0 items-center gap-1 truncate text-primary underline underline-offset-2"
                >
                  <span className="truncate">{task.link}</span>
                  <RiExternalLinkLine className="size-3 shrink-0" />
                </a>
              ) : (
                <button
                  type="button"
                  aria-label={`Copy ${task.link}`}
                  onClick={() => void handleCopyLink()}
                  className="inline-flex min-w-0 items-center gap-1 border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] hover:bg-muted"
                >
                  <span className="truncate">{task.link}</span>
                  <RiFileCopyLine className="size-3 shrink-0" />
                </button>
              )
            ) : (
              <span className="px-2 text-muted-foreground">None</span>
            )}
            {!readOnly ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Edit link"
                onClick={() => {
                  setLinkDraft(task.link)
                  setEditingLink(true)
                }}
              >
                <RiEditLine />
              </Button>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
