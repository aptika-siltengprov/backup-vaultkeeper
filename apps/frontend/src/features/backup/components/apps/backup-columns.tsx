import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { TriggerBadge } from '@/components/shared/trigger-badge'
import type { BackupJob } from '@/types'
import { formatFailureReason } from '@/features/backup/types/backup-job'
import {
  RiDownload2Line,
  RiInformationLine,
  RiLoaderLine,
  RiPlayLine,
  RiStopLine,
  RiShieldCheckLine,
} from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'
import { TableActions, type TableAction } from '@/components/shared/table-actions'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { formatBytes, formatDuration } from '@/lib/formatters'
import { formatRelativeTime } from '@/lib/date'
import { triggerBackup } from '@/services/trigger-backup'
import { cancelBackupJob } from '@/services/cancel-backup-job'
import { verifyBackupFile } from '@/services/verify-backup-file'
import { BackupDetailDialog } from './backup-detail-dialog'
import { toast } from 'sonner'
import * as React from 'react'

interface BackupRowActionsProps {
  job: BackupJob
  appId: number
  onSuccess?: () => void
}

export function BackupRowActions({ job, appId, onSuccess }: BackupRowActionsProps) {
  const [loading, setLoading] = React.useState(false)
  const [verifying, setVerifying] = React.useState(false)
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false)
  const [detailOpen, setDetailOpen] = React.useState(false)

  const handleVerify = React.useCallback(async () => {
    setVerifying(true)
    try {
      const result = await verifyBackupFile(job.id)
      if (result.success && result.verification) {
        if (result.verification.status === 'success') {
          toast.success('Backup file verified successfully')
        } else {
          toast.error(result.verification.errorMessage || 'Backup file verification failed')
        }
        onSuccess?.()
      } else {
        toast.error(result.error || 'Failed to verify backup file')
      }
    } catch {
      toast.error('Failed to verify backup file')
    } finally {
      setVerifying(false)
    }
  }, [job.id, onSuccess])

  const handleDownload = () => {
    window.open(`/api/backup-jobs/${job.id}/download`, '_blank')
  }

  const handleRetry = React.useCallback(async () => {
    setLoading(true)

    try {
      const result = await triggerBackup(appId, job.storageTargetId)

      if (result.success) {
        toast.success('Backup triggered successfully')
        onSuccess?.()
      } else {
        toast.error(result.error || 'Failed to trigger backup')
      }
    } catch {
      toast.error('Failed to trigger backup')
    } finally {
      setLoading(false)
    }
  }, [appId, job.storageTargetId, onSuccess])

  const handleCancel = React.useCallback(async () => {
    setLoading(true)

    try {
      const result = await cancelBackupJob(appId, job.id)

      if (result.success) {
        toast.success('Backup job cancelled')
        setCancelConfirmOpen(false)
        onSuccess?.()
      } else {
        toast.error(result.error || 'Failed to cancel backup')
      }
    } catch {
      toast.error('Failed to cancel backup')
    } finally {
      setLoading(false)
    }
  }, [appId, job.id, onSuccess])

  const actions: TableAction<BackupJob>[] = [
    {
      key: 'download',
      label: 'Download backup file',
      icon: RiDownload2Line,
      hidden: (j) => !j.filePath,
      onClick: () => handleDownload(),
    },
    {
      key: 'verify',
      label: verifying ? 'Verifying...' : 'Verify File',
      icon: verifying ? RiLoaderLine : RiShieldCheckLine,
      hidden: (j) => !(j.status === 'success' && j.filePath),
      disabled: verifying,
      onClick: () => handleVerify(),
    },
    {
      key: 'retry',
      label: 'Retry',
      icon: RiPlayLine,
      hidden: (j) => !(j.status === 'failed' || j.status === 'rejected'),
      disabled: loading,
      onClick: () => handleRetry(),
    },
    {
      key: 'cancel',
      label: 'Cancel',
      icon: RiStopLine,
      variant: 'danger',
      hidden: (j) => !(j.status === 'triggered' || j.status === 'in_progress'),
      disabled: loading,
      onClick: () => setCancelConfirmOpen(true),
    },
    {
      key: 'detail',
      label: 'Detail',
      icon: RiInformationLine,
      onClick: () => setDetailOpen(true),
    },
  ]

  return (
    <>
      <TableActions actions={actions} row={job} maxVisible={3} />
      <ConfirmDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title="Cancel Backup"
        description="Are you sure you want to cancel this backup job?"
        confirmText="Cancel Job"
        onConfirm={handleCancel}
        loading={loading}
      />
      <BackupDetailDialog job={job} open={detailOpen} onOpenChange={setDetailOpen} />
    </>
  )
}

export const getBackupColumns = (appId: number, onSuccess?: () => void): ColumnDef<BackupJob>[] => [
  {
    accessorKey: 'status',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const status = row.original.status
      switch (status) {
        case 'triggered':
          return <StatusBadge status="info">Triggered</StatusBadge>
        case 'in_progress':
          return (
            <StatusBadge status="info">
              <RiLoaderLine className="h-3 w-3 animate-spin mr-1" />
              In Progress
            </StatusBadge>
          )
        case 'success':
          return <StatusBadge status="success">Success</StatusBadge>
        case 'failed':
          return <StatusBadge status="destructive">Failed</StatusBadge>
        case 'rejected':
          return <StatusBadge status="warning">Rejected</StatusBadge>
        default:
          return <StatusBadge status="muted">{status}</StatusBadge>
      }
    },
  },
  {
    accessorKey: 'triggeredBy',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Trigger" />,
    cell: ({ row }) => <TriggerBadge triggeredBy={row.original.triggeredBy} />,
  },
  {
    accessorKey: 'storageTargetName',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Storage Target" />,
    cell: ({ row }) => {
      return <span>{row.original.storageTargetName}</span>
    },
  },
  {
    accessorKey: 'triggeredAt',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Triggered At" />,
    cell: ({ row }) => {
      const date = row.original.triggeredAt
      return (
        <span
          title={date}
          className="cursor-help underline decoration-dotted decoration-muted-foreground/30"
        >
          {formatRelativeTime(date)}
        </span>
      )
    },
  },
  {
    accessorKey: 'durationSeconds',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Duration" />,
    cell: ({ row }) => {
      const duration = row.original.durationSeconds
      return <span>{formatDuration(duration)}</span>
    },
  },
  {
    accessorKey: 'bytesUploaded',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Size" />,
    cell: ({ row }) => {
      const bytes = row.original.bytesUploaded
      return <span>{formatBytes(bytes)}</span>
    },
  },
  {
    accessorKey: 'errorMessage',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Error" />,
    cell: ({ row }) => {
      const error = row.original.errorMessage
      const reason = row.original.failureReason
      if (!error && !reason) return <span className="text-muted-foreground">-</span>
      const reasonLabel = reason ? formatFailureReason(reason) : null
      const display =
        reasonLabel && error ? `${reasonLabel}: ${error}` : (reasonLabel ?? error ?? '')
      const truncated = display.length > 50 ? `${display.substring(0, 50)}...` : display
      return (
        <span
          title={display}
          className="text-destructive truncate max-w-[250px] inline-block cursor-help"
        >
          {truncated}
        </span>
      )
    },
  },
  {
    id: 'actions',
    header: '',
    enableSorting: false,
    cell: ({ row }) => <BackupRowActions job={row.original} appId={appId} onSuccess={onSuccess} />,
  },
]
