import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { fetchAuthMode, useSession } from '@/lib/auth-client'
import { createTaskComment, deleteTaskComment, updateTaskComment } from '../../api/comments-api'
import type { TaskCommentRecord } from '../../types/task'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { TaskCommentComposer } from './task-comment-composer'
import { TaskCommentItem } from './task-comment-item'

interface TaskCommentsProps {
  taskId: number
  comments: TaskCommentRecord[]
  readOnly: boolean
  onChanged?: () => Promise<void> | void
}

export function TaskComments({ taskId, comments, readOnly, onChanged }: TaskCommentsProps) {
  const sessionResult = useSession()
  const currentUserId = sessionResult?.data?.user?.id
  const [authMode, setAuthMode] = useState<'password' | 'full' | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<TaskCommentRecord | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  useEffect(() => {
    if (readOnly) return
    let cancelled = false
    void fetchAuthMode().then((mode) => {
      if (!cancelled) setAuthMode(mode)
    })
    return () => {
      cancelled = true
    }
  }, [readOnly])

  const canModifyComment = (comment: TaskCommentRecord): boolean => {
    if (readOnly || authMode === null) return false
    if (authMode === 'full') {
      return Boolean(currentUserId && comment.authorUserId === currentUserId)
    }
    return true
  }

  const handleSubmit = async (bodyMarkdown: string): Promise<boolean> => {
    if (readOnly) return false
    const result = await createTaskComment(taskId, { bodyMarkdown })
    if (!result.success) {
      toast.error(result.error)
      return false
    }
    await onChanged?.()
    return true
  }

  const handleSaveEdit = async (commentId: number, bodyMarkdown: string): Promise<boolean> => {
    if (readOnly) return false
    const result = await updateTaskComment(commentId, { bodyMarkdown })
    if (!result.success) {
      toast.error(result.error)
      return false
    }
    await onChanged?.()
    return true
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting || readOnly) return
    setDeleting(true)
    setDeleteError(null)
    const result = await deleteTaskComment(deleteTarget.id)
    setDeleting(false)
    if (!result.success) {
      setDeleteError(result.error)
      return
    }
    setDeleteTarget(null)
    await onChanged?.()
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Comments
        </h2>
        <span className="font-mono text-xs text-muted-foreground">{comments.length}</span>
      </div>

      {comments.length > 0 ? (
        <div className="space-y-3">
          {comments.map((comment) => (
            <TaskCommentItem
              key={comment.id}
              comment={comment}
              canModify={canModifyComment(comment)}
              onSaveEdit={handleSaveEdit}
              onRequestDelete={(target) => {
                setDeleteError(null)
                setDeleteTarget(target)
              }}
            />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground italic">No comments yet.</p>
      )}

      {!readOnly ? <TaskCommentComposer onSubmit={handleSubmit} /> : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete comment?"
        description="This will permanently delete this comment."
        confirmText="Delete permanently"
        onConfirm={() => void handleConfirmDelete()}
        loading={deleting}
        error={deleteError}
      />
    </section>
  )
}
