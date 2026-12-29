import { Input } from '@/components/ui/input'
import { createTask } from '../../api/tasks-api'
import type { TaskRecord, TaskStatus } from '../../types/task'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

export function ColumnQuickAdd({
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
