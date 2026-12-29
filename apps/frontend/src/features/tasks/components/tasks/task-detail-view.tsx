import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { deleteTask, updateTask } from '../../api/tasks-api'
import type { TaskDetailRecord } from '../../types/task'
import {
  RiArchiveLine,
  RiContractLeftRightLine,
  RiDeleteBinLine,
  RiExpandDiagonalLine,
  RiRestartLine,
} from '@remixicon/react'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { MarkdownEditor } from './markdown-editor'
import { TaskComments } from './task-comments'
import { TaskProperties } from './task-properties'
import { TaskSubtasks } from './task-subtasks'

export interface TaskDetailViewProps {
  task: TaskDetailRecord
  mode: 'panel' | 'page'
  isProjectArchived?: boolean
  onTaskUpdated?: () => Promise<void> | void
  onTaskDeleted?: () => Promise<void> | void
}

export function TaskDetailView({
  task,
  mode,
  isProjectArchived = false,
  onTaskUpdated,
  onTaskDeleted,
}: TaskDetailViewProps) {
  const isArchived = task.archivedAt !== null
  const isReadOnly = isProjectArchived

  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(task.title)
  const [prevTitle, setPrevTitle] = useState(task.title)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [archiving, setArchiving] = useState(false)

  if (task.title !== prevTitle) {
    setPrevTitle(task.title)
    setTitleDraft(task.title)
  }

  const commitTitleEdit = async () => {
    setEditingTitle(false)
    const trimmed = titleDraft.trim()
    if (!trimmed || trimmed === task.title) {
      setTitleDraft(task.title)
      return
    }
    const result = await updateTask(task.id, { title: trimmed })
    if (!result.success) {
      toast.error(result.error)
      setTitleDraft(task.title)
      return
    }
    toast.success('Task title updated')
    await onTaskUpdated?.()
  }

  const handleToggleArchive = async () => {
    if (isReadOnly || archiving) return
    setArchiving(true)
    const nextArchived = !isArchived
    const result = await updateTask(task.id, { archived: nextArchived })
    setArchiving(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(nextArchived ? `Task ${task.taskKey} archived` : `Task ${task.taskKey} restored`)
    await onTaskUpdated?.()
  }

  const handleDeleteConfirm = async () => {
    setDeleting(true)
    setDeleteError(null)
    const result = await deleteTask(task.id)
    setDeleting(false)
    if (!result.success) {
      setDeleteError(result.error)
      return
    }
    setDeleteDialogOpen(false)
    toast.success(`Task ${task.taskKey} permanently deleted`)
    await onTaskDeleted?.()
  }

  const handleSaveDescription = async (descriptionMarkdown: string) => {
    const result = await updateTask(task.id, { descriptionMarkdown })
    if (!result.success) {
      toast.error(result.error)
      return false
    }
    toast.success('Description saved')
    await onTaskUpdated?.()
    return true
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-[11px]">
              {task.taskKey}
            </Badge>
            {isArchived ? (
              <Badge variant="secondary" className="text-[11px]">
                Archived
              </Badge>
            ) : null}
          </div>

          {editingTitle ? (
            <Input
              aria-label="Task title"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => void commitTitleEdit()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void commitTitleEdit()
                } else if (e.key === 'Escape') {
                  setTitleDraft(task.title)
                  setEditingTitle(false)
                }
              }}
              autoFocus
              className="h-9 text-lg font-semibold tracking-tight"
            />
          ) : isReadOnly ? (
            <h2 className="text-lg font-semibold tracking-tight">{task.title}</h2>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTitleDraft(task.title)
                setEditingTitle(true)
              }}
              className="w-full text-left text-lg font-semibold tracking-tight hover:bg-muted/50"
            >
              {task.title}
            </button>
          )}
        </div>

        <div className={cn('flex shrink-0 items-center gap-1', mode === 'panel' && 'pr-8')}>
          {mode === 'panel' ? (
            <Button variant="ghost" size="sm" asChild>
              <Link
                to="/projects/$projectId/tasks/$taskKey"
                params={{ projectId: String(task.projectId), taskKey: task.taskKey }}
              >
                <RiExpandDiagonalLine />
                Expand
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" asChild>
              <Link
                to="/projects/$projectId"
                params={{ projectId: String(task.projectId) }}
                search={{ task: task.taskKey }}
              >
                <RiContractLeftRightLine />
                Back to board
              </Link>
            </Button>
          )}

          {!isReadOnly ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={isArchived ? 'Restore task' : 'Archive task'}
                title={isArchived ? 'Restore task' : 'Archive task'}
                disabled={archiving}
                onClick={() => void handleToggleArchive()}
              >
                {isArchived ? <RiRestartLine /> : <RiArchiveLine />}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Delete task"
                title="Delete task"
                onClick={() => {
                  setDeleteError(null)
                  setDeleteDialogOpen(true)
                }}
              >
                <RiDeleteBinLine className="text-destructive" />
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <TaskProperties task={task} readOnly={isReadOnly} onTaskUpdated={onTaskUpdated} />

      <section className="space-y-2">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Description
        </h2>
        <MarkdownEditor
          value={task.descriptionMarkdown}
          onSave={handleSaveDescription}
          readOnly={isReadOnly}
          placeholder="Add a description in Markdown..."
          emptyPreviewText="No description yet."
          minRows={8}
          ariaLabel="Description markdown"
        />
      </section>

      <TaskSubtasks
        taskId={task.id}
        subtasks={task.subtasks}
        readOnly={isReadOnly}
        onChanged={onTaskUpdated}
      />

      <TaskComments
        taskId={task.id}
        comments={task.comments}
        readOnly={isReadOnly}
        onChanged={onTaskUpdated}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title={`Delete ${task.taskKey}?`}
        description={`This will permanently delete "${task.title}" and all of its subtasks. Task numbers are never reused.`}
        confirmText="Delete permanently"
        onConfirm={() => void handleDeleteConfirm()}
        loading={deleting}
        error={deleteError}
      />
    </div>
  )
}
