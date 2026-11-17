import { ConfirmDialog } from '@/components/shared/confirm-dialog'

export interface ProjectDeleteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectName: string
  onConfirm: () => Promise<void> | void
  isPending?: boolean
}

export function ProjectDeleteDialog({
  open,
  onOpenChange,
  projectName,
  onConfirm,
  isPending = false,
}: ProjectDeleteDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Permanently delete ${projectName}?`}
      description={`This action cannot be undone. All Tasks, Milestones, Backup Jobs, Backup Keys, and Uptime Services, Monitors, and Incidents belonging to "${projectName}" will be permanently deleted.`}
      confirmText="Delete Permanently"
      onConfirm={onConfirm}
      loading={isPending}
    />
  )
}
