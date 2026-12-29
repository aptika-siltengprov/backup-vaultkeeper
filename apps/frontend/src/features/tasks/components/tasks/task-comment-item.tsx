import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { formatDateTime } from '@/lib/date'
import type { TaskCommentRecord } from '../../types/task'
import { RiDeleteBinLine, RiEditLine, RiRobot2Line } from '@remixicon/react'
import { useState } from 'react'
import { MarkdownContent } from './markdown-content'

interface TaskCommentItemProps {
  comment: TaskCommentRecord
  canModify: boolean
  onSaveEdit: (commentId: number, bodyMarkdown: string) => Promise<boolean>
  onRequestDelete: (comment: TaskCommentRecord) => void
}

export function TaskCommentItem({
  comment,
  canModify,
  onSaveEdit,
  onRequestDelete,
}: TaskCommentItemProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editDraft, setEditDraft] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const isEdited = comment.updatedAt !== comment.createdAt

  const handleSave = async () => {
    const trimmed = editDraft.trim()
    if (!trimmed) {
      setEditError('Comment cannot be empty')
      return
    }
    if (savingEdit) return
    setEditError(null)
    setSavingEdit(true)
    const ok = await onSaveEdit(comment.id, trimmed)
    setSavingEdit(false)
    if (ok) {
      setIsEditing(false)
      setEditDraft('')
    }
  }

  return (
    <article
      data-testid={`task-comment-${comment.id}`}
      className="group space-y-2 rounded-lg border bg-card p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-foreground">{comment.authorName}</span>
          {comment.agentKeyLabel ? (
            <Badge variant="secondary" className="gap-1 px-2 py-0 text-[10px]">
              <RiRobot2Line className="size-3" aria-hidden="true" />
              <span>Agent</span>
              <span className="font-mono text-muted-foreground">{comment.agentKeyLabel}</span>
            </Badge>
          ) : null}
          <span className="text-muted-foreground">{formatDateTime(comment.createdAt)}</span>
          {isEdited ? (
            <span className="text-[11px] text-muted-foreground italic">edited</span>
          ) : null}
        </div>

        {canModify && !isEditing ? (
          <div className="flex shrink-0 items-center gap-1 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Edit comment"
              onClick={() => {
                setEditDraft(comment.bodyMarkdown)
                setEditError(null)
                setIsEditing(true)
              }}
            >
              <RiEditLine className="text-muted-foreground" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Delete comment"
              onClick={() => onRequestDelete(comment)}
            >
              <RiDeleteBinLine className="text-muted-foreground hover:text-destructive" />
            </Button>
          </div>
        ) : null}
      </div>

      {isEditing ? (
        <div className="space-y-2">
          <Textarea
            aria-label="Edit comment"
            aria-invalid={editError ? true : undefined}
            value={editDraft}
            onChange={(e) => {
              setEditDraft(e.target.value)
              if (editError) setEditError(null)
            }}
            rows={3}
            disabled={savingEdit}
            className="font-mono text-xs/relaxed"
          />
          {editError ? (
            <p role="alert" className="text-xs text-destructive">
              {editError}
            </p>
          ) : null}
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={savingEdit}
              onClick={() => {
                setIsEditing(false)
                setEditDraft('')
                setEditError(null)
              }}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" disabled={savingEdit} onClick={() => void handleSave()}>
              {savingEdit ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="text-xs/relaxed text-foreground">
          <MarkdownContent>{comment.bodyMarkdown}</MarkdownContent>
        </div>
      )}
    </article>
  )
}
