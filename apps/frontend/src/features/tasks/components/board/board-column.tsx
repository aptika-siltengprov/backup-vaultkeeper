import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createTask } from '../../api/tasks-api'
import type { TaskRecord, TaskStatus } from '../../types/task'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { RiArchiveLine } from '@remixicon/react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { TaskBoardCard } from '../tasks/task-board-card'
import { getColumnId, type BoardColumnLimit } from './board-utils'

function ColumnQuickAdd({
  projectId,
  status,
  label,
  onCreated,
}: {
  projectId: number
  status: TaskStatus
  label: string
  onCreated: (task: TaskRecord) => void
}) {
  const [title, setTitle] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed || isSubmitting) return

    setIsSubmitting(true)
    const result = await createTask(projectId, { title: trimmed, status })
    setIsSubmitting(false)

    if (!result.success) {
      toast.error(result.error)
      return
    }

    setTitle('')
    onCreated(result.data)
  }

  return (
    <form onSubmit={handleSubmit} className="mt-2 pt-1">
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="+ Add task"
        aria-label={`Add task to ${label}`}
        disabled={isSubmitting}
        className="h-8 border-dashed bg-background/60 text-xs placeholder:text-muted-foreground/80"
      />
    </form>
  )
}

export interface BoardColumnProps {
  projectId: number
  status: TaskStatus
  label: string
  columnTasks: TaskRecord[]
  visibleCount: number
  stepSize: BoardColumnLimit
  isArchived: boolean
  onSelectTask?: (task: TaskRecord) => void
  onStatusChange: (task: TaskRecord, nextStatus: TaskStatus) => void
  onTaskCreated: (task: TaskRecord) => void
  onShowMore: () => void
  onShowLess: () => void
  onArchiveDone?: () => void
}

export function BoardColumn({
  projectId,
  status,
  label,
  columnTasks,
  visibleCount,
  stepSize,
  isArchived,
  onSelectTask,
  onStatusChange,
  onTaskCreated,
  onShowMore,
  onShowLess,
  onArchiveDone,
}: BoardColumnProps) {
  const { setNodeRef } = useDroppable({
    id: getColumnId(status),
    data: { type: 'column', status },
    disabled: isArchived,
  })

  const visibleTasks = stepSize === 'all' ? columnTasks : columnTasks.slice(0, visibleCount)
  const remaining = columnTasks.length - visibleTasks.length
  const showMoreStep = stepSize === 'all' ? 0 : Math.min(stepSize, remaining)
  const canShowMore = stepSize !== 'all' && remaining > 0
  const canShowLess = stepSize !== 'all' && visibleCount > stepSize && columnTasks.length > stepSize

  return (
    <section
      ref={setNodeRef}
      data-testid={`board-column-${status}`}
      aria-label={label}
      className="flex min-h-[420px] w-72 shrink-0 flex-col rounded-xl border bg-muted/30 p-2.5 lg:min-w-[230px] lg:flex-1"
    >
      <header className="mb-2.5 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-foreground uppercase">{label}</h3>
          <span className="font-mono text-xs text-muted-foreground">{columnTasks.length}</span>
        </div>
        {status === 'done' && columnTasks.length > 0 && !isArchived && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onArchiveDone}
            className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <RiArchiveLine className="mr-1 size-3" aria-hidden="true" />
            Archive all Done
          </Button>
        )}
      </header>

      <SortableContext items={visibleTasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-2">
          {visibleTasks.map((task) => (
            <TaskBoardCard
              key={task.id}
              task={task}
              isArchived={isArchived}
              onClick={onSelectTask}
              onStatusChange={onStatusChange}
            />
          ))}
        </div>
      </SortableContext>

      {(canShowMore || canShowLess) && (
        <div className="mt-2 flex flex-col gap-1">
          {canShowMore && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onShowMore}
              className="w-full text-muted-foreground hover:text-foreground"
            >
              Show {showMoreStep} more ({remaining} remaining)
            </Button>
          )}
          {canShowLess && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onShowLess}
              className="w-full text-muted-foreground/80 hover:text-foreground"
            >
              Show less
            </Button>
          )}
        </div>
      )}

      {!isArchived && (
        <ColumnQuickAdd
          projectId={projectId}
          status={status}
          label={label}
          onCreated={onTaskCreated}
        />
      )}
    </section>
  )
}
