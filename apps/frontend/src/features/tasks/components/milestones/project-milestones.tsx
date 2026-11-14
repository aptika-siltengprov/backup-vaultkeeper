import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { deleteMilestone, fetchProjectMilestones, updateMilestone } from '../../api/milestones-api'
import { formatTaskDueDate } from '@/lib/task-constants'
import type { MilestoneWithCounts } from '../../types/milestone'
import {
  RiAddLine,
  RiCalendarLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiEditLine,
  RiRestartLine,
} from '@remixicon/react'
import { Await, useRouter } from '@tanstack/react-router'
import { useState, useCallback, useMemo } from 'react'
import { toast } from 'sonner'
import { MilestoneDialog } from './milestone-dialog'

interface ProjectMilestonesProps {
  projectId: number
  isArchived: boolean
  milestonesPromise?: Promise<MilestoneWithCounts[]>
}

export function ProjectMilestones({
  projectId,
  isArchived,
  milestonesPromise,
}: ProjectMilestonesProps) {
  const router = useRouter()
  const [localPromise, setLocalPromise] = useState<Promise<MilestoneWithCounts[]> | null>(null)
  const fallbackPromise = useMemo(
    () => (milestonesPromise ? undefined : fetchProjectMilestones(projectId)),
    [milestonesPromise, projectId],
  )
  const activePromise: Promise<MilestoneWithCounts[]> =
    milestonesPromise ?? localPromise ?? fallbackPromise ?? fetchProjectMilestones(projectId)

  const invalidateMilestones = useCallback(async () => {
    if (!milestonesPromise) {
      setLocalPromise(fetchProjectMilestones(projectId))
    }
    await router.invalidate()
  }, [milestonesPromise, projectId, router])

  const [formOpen, setFormOpen] = useState(false)
  const [editingMilestone, setEditingMilestone] = useState<MilestoneWithCounts | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  const [closeConfirmTarget, setCloseConfirmTarget] = useState<{
    milestone: MilestoneWithCounts
    unfinishedCount: number
  } | null>(null)
  const [forcingClose, setForcingClose] = useState(false)
  const [closeError, setCloseError] = useState<string | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<MilestoneWithCounts | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const openCreateDialog = () => {
    setEditingMilestone(null)
    setFormOpen(true)
  }

  const openEditDialog = (milestone: MilestoneWithCounts) => {
    setEditingMilestone(milestone)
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
    await invalidateMilestones()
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
    await invalidateMilestones()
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
    await invalidateMilestones()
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
    await invalidateMilestones()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Group tasks into milestones or goals with optional target dates.
        </p>
        <Button size="sm" onClick={openCreateDialog} disabled={isArchived}>
          <RiAddLine className="size-4" />
          New milestone
        </Button>
      </div>

      <Await promise={activePromise} fallback={<TableSkeleton />}>
        {(milestones) =>
          milestones.length === 0 ? (
            <EmptyState message="No milestones yet. Create one to track milestone progress across tasks." />
          ) : (
            <div className="divide-y rounded-xl border bg-card overflow-hidden">
              {milestones.map((milestone) => {
                const doneCount = Math.max(
                  0,
                  milestone.totalTaskCount - milestone.unfinishedTaskCount,
                )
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
                            {formatTaskDueDate(milestone.targetDate, { includeYear: true })}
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
          )
        }
      </Await>

      <MilestoneDialog
        open={formOpen}
        projectId={projectId}
        editingMilestone={editingMilestone}
        onOpenChange={setFormOpen}
        onSuccess={invalidateMilestones}
      />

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
