import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { mergeErrors } from '@/components/shared/field-errors'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { Input } from '@/components/ui/input'
import {
  createMilestone,
  deleteMilestone,
  fetchProjectMilestones,
  updateMilestone,
} from '@/services/milestones-api'
import type { MilestoneWithCounts } from '@/types'
import {
  RiAddLine,
  RiCalendarLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiEditLine,
  RiRestartLine,
} from '@remixicon/react'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

const milestoneFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Milestone name is required')
    .max(100, 'Milestone name must not exceed 100 characters'),
  targetDate: z
    .string()
    .refine(
      (val) => val.trim() === '' || /^\d{4}-\d{2}-\d{2}$/.test(val.trim()),
      'Target date must be a valid YYYY-MM-DD date',
    ),
})
interface ProjectMilestonesProps {
  projectId: number
  isArchived: boolean
}

function formatTargetDate(dateStr: string): string {
  const [yearStr, monthStr, dayStr] = dateStr.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const day = Number(dayStr)
  if (!year || !month || !day) return dateStr
  const date = new Date(year, month - 1, day)
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

export function ProjectMilestones({ projectId, isArchived }: ProjectMilestonesProps) {
  const router = useRouter()
  const [milestones, setMilestones] = React.useState<MilestoneWithCounts[]>([])
  const [loading, setLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingMilestone, setEditingMilestone] = React.useState<MilestoneWithCounts | null>(null)
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const [busyId, setBusyId] = React.useState<number | null>(null)

  const [closeConfirmTarget, setCloseConfirmTarget] = React.useState<{
    milestone: MilestoneWithCounts
    unfinishedCount: number
  } | null>(null)
  const [forcingClose, setForcingClose] = React.useState(false)
  const [closeError, setCloseError] = React.useState<string | null>(null)

  const [deleteTarget, setDeleteTarget] = React.useState<MilestoneWithCounts | null>(null)
  const [deleting, setDeleting] = React.useState(false)
  const [deleteError, setDeleteError] = React.useState<string | null>(null)

  const loadMilestones = React.useCallback(
    async (signal?: AbortSignal) => {
      try {
        setLoadError(null)
        const list = await fetchProjectMilestones(projectId, signal)
        setMilestones(list)
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setLoadError(err instanceof Error ? err.message : 'Failed to load milestones')
      } finally {
        setLoading(false)
      }
    },
    [projectId],
  )

  React.useEffect(() => {
    const controller = new AbortController()
    fetchProjectMilestones(projectId, controller.signal)
      .then((list) => {
        setLoadError(null)
        setMilestones(list)
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setLoadError(err instanceof Error ? err.message : 'Failed to load milestones')
      })
      .finally(() => {
        setLoading(false)
      })
    return () => controller.abort()
  }, [projectId])

  const form = useForm({
    defaultValues: {
      name: '',
      targetDate: '',
    },
    validators: {
      onSubmit: milestoneFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})

      const trimmedName = value.name.trim()
      const targetDate = value.targetDate.trim() ? value.targetDate.trim() : null

      if (editingMilestone) {
        const result = await updateMilestone(editingMilestone.id, {
          name: trimmedName,
          targetDate,
        })
        if (!result.success) {
          setServerError(result.error)
          if (result.fieldErrors) {
            setServerFieldErrors(result.fieldErrors)
          }
          return
        }
        toast.success('Milestone updated')
        setFormOpen(false)
        await loadMilestones()
        await router.invalidate()
        return
      }

      const result = await createMilestone(projectId, {
        name: trimmedName,
        targetDate,
      })
      if (!result.success) {
        setServerError(result.error)
        if (result.fieldErrors) {
          setServerFieldErrors(result.fieldErrors)
        }
        return
      }
      toast.success('Milestone created')
      setFormOpen(false)
      await loadMilestones()
    },
  })

  const openCreateDialog = () => {
    setEditingMilestone(null)
    form.reset({ name: '', targetDate: '' })
    setServerError(null)
    setServerFieldErrors({})
    setFormOpen(true)
  }

  const openEditDialog = (milestone: MilestoneWithCounts) => {
    setEditingMilestone(milestone)
    form.reset({ name: milestone.name, targetDate: milestone.targetDate ?? '' })
    setServerError(null)
    setServerFieldErrors({})
    setFormOpen(true)
  }

  const handleCloseMilestone = async (milestone: MilestoneWithCounts) => {
    setBusyId(milestone.id)
    const result = await updateMilestone(milestone.id, { state: 'closed' })
    setBusyId(null)

    if (!result.success) {
      if (typeof result.unfinishedTaskCount === 'number') {
        setCloseError(null)
        setCloseConfirmTarget({
          milestone,
          unfinishedCount: result.unfinishedTaskCount,
        })
        return
      }
      toast.error(result.error)
      return
    }

    toast.success('Milestone closed')
    await loadMilestones()
    await router.invalidate()
  }

  const handleForceCloseConfirm = async () => {
    if (!closeConfirmTarget) return
    setForcingClose(true)
    setCloseError(null)
    const result = await updateMilestone(closeConfirmTarget.milestone.id, {
      state: 'closed',
      force: true,
    })
    setForcingClose(false)
    if (!result.success) {
      setCloseError(result.error)
      return
    }
    toast.success('Milestone closed')
    setCloseConfirmTarget(null)
    await loadMilestones()
    await router.invalidate()
  }

  const handleReopenMilestone = async (milestone: MilestoneWithCounts) => {
    setBusyId(milestone.id)
    const result = await updateMilestone(milestone.id, { state: 'open' })
    setBusyId(null)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success('Milestone reopened')
    await loadMilestones()
    await router.invalidate()
  }

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError(null)
    const result = await deleteMilestone(deleteTarget.id)
    setDeleting(false)
    if (!result.success) {
      setDeleteError(result.error)
      return
    }
    toast.success('Milestone deleted')
    setDeleteTarget(null)
    await loadMilestones()
    await router.invalidate()
  }

  if (loading) {
    return <TableSkeleton />
  }

  if (loadError) {
    return <ErrorState message={loadError} />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Group tasks into releases or goals with optional target dates.
        </p>
        <Button size="sm" onClick={openCreateDialog} disabled={isArchived}>
          <RiAddLine className="size-4" />
          New milestone
        </Button>
      </div>

      {milestones.length === 0 ? (
        <EmptyState message="No milestones yet. Create one to track release progress across tasks." />
      ) : (
        <div className="divide-y rounded-md border bg-card">
          {milestones.map((milestone) => {
            const doneCount = Math.max(0, milestone.totalTaskCount - milestone.unfinishedTaskCount)
            const progressPercent =
              milestone.totalTaskCount > 0
                ? Math.round((doneCount / milestone.totalTaskCount) * 100)
                : 0
            const isBusy = busyId === milestone.id

            return (
              <div
                key={milestone.id}
                data-testid={`milestone-row-${milestone.id}`}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{milestone.name}</span>
                    <Badge
                      variant={milestone.state === 'open' ? 'secondary' : 'outline'}
                      className="text-xs capitalize"
                    >
                      {milestone.state}
                    </Badge>
                    {milestone.targetDate ? (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <RiCalendarLine className="size-3.5" />
                        {formatTargetDate(milestone.targetDate)}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-primary transition-all"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {doneCount} / {milestone.totalTaskCount} done
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openEditDialog(milestone)}
                    disabled={isArchived || isBusy}
                  >
                    <RiEditLine className="size-4" />
                    Edit
                  </Button>

                  {milestone.state === 'open' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCloseMilestone(milestone)}
                      disabled={isArchived || isBusy}
                    >
                      <RiCheckLine className="size-4" />
                      Close
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleReopenMilestone(milestone)}
                      disabled={isArchived || isBusy}
                    >
                      <RiRestartLine className="size-4" />
                      Reopen
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => {
                      setDeleteError(null)
                      setDeleteTarget(milestone)
                    }}
                    disabled={isArchived || isBusy}
                  >
                    <RiDeleteBinLine className="size-4" />
                    Delete
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!form.state.isSubmitting) setFormOpen(open)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingMilestone ? 'Edit milestone' : 'New milestone'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              e.stopPropagation()
              void form.handleSubmit()
            }}
            className="space-y-4"
          >
            {serverError && Object.keys(serverFieldErrors).length === 0 ? (
              <p role="alert" className="text-xs text-destructive">
                {serverError}
              </p>
            ) : null}

            <form.Field name="name">
              {(field) => {
                const errors = mergeErrors(field.state.meta.errors, serverFieldErrors.name)
                return (
                  <FieldWrapper
                    label="Name"
                    htmlFor="milestone-name"
                    errors={errors}
                    invalid={errors.length > 0}
                  >
                    <Input
                      id="milestone-name"
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="e.g. v1.0 Launch"
                      maxLength={100}
                      autoFocus
                    />
                  </FieldWrapper>
                )
              }}
            </form.Field>

            <form.Field name="targetDate">
              {(field) => {
                const errors = mergeErrors(field.state.meta.errors, serverFieldErrors.targetDate)
                return (
                  <FieldWrapper
                    label="Target date (optional)"
                    htmlFor="milestone-target-date"
                    errors={errors}
                    invalid={errors.length > 0}
                  >
                    <Input
                      id="milestone-target-date"
                      name={field.name}
                      type="date"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                  </FieldWrapper>
                )
              }}
            </form.Field>

            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setFormOpen(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {editingMilestone ? 'Save' : 'Create milestone'}
                  </Button>
                </DialogFooter>
              )}
            </form.Subscribe>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={closeConfirmTarget !== null}
        onOpenChange={(open) => {
          if (!open) setCloseConfirmTarget(null)
        }}
        title="Close milestone with unfinished tasks?"
        description={
          closeConfirmTarget
            ? `"${closeConfirmTarget.milestone.name}" still has ${closeConfirmTarget.unfinishedCount} unfinished ${closeConfirmTarget.unfinishedCount === 1 ? 'task' : 'tasks'}. Closing it will leave those tasks as they are.`
            : ''
        }
        confirmText="Close milestone"
        onConfirm={() => void handleForceCloseConfirm()}
        error={closeError}
        loading={forcingClose}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete milestone"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.name}"? Tasks assigned to this milestone will have their milestone cleared.`
            : ''
        }
        confirmText="Delete"
        onConfirm={() => void handleDeleteConfirm()}
        error={deleteError}
        loading={deleting}
      />
    </div>
  )
}
