import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import type { BackupJob } from '@/types'
import {
  RiDownload2Line,
  RiInformationLine,
  RiLoaderLine,
  RiPlayLine,
  RiStopLine,
  RiShieldCheckLine,
} from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'
import { ActionMenu } from '@/components/shared/action-menu'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { formatBytes, formatDuration } from '@/lib/formatters'
import { formatRelativeTime } from '@/lib/date'
import { triggerBackup } from '@/services/trigger-backup'
import { cancelBackupJob } from '@/services/cancel-backup-job'
import { verifyBackupFile } from '@/services/verify-backup-file'
import { BackupDetailDialog } from '@/routes/_auth/apps/-components/backup-detail-dialog'
import { toast } from 'sonner'
import * as React from 'react'

interface BackupRowActionsProps {
  job: BackupJob
  appId: number
  onSuccess?: () => void
}

function BackupRowActions({ job, appId, onSuccess }: BackupRowActionsProps) {
  const [loading, setLoading] = React.useState(false)
  const [downloading, setDownloading] = React.useState(false)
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

  const handleDownload = async () => {
    setDownloading(true)
    try {
      const res = await fetch(`/api/backup-jobs/${job.id}/download`)
      if (!res.ok) throw new Error('Download failed')

      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = job.fileName || `backup-${job.id}`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Failed to download backup file')
    } finally {
      setDownloading(false)
    }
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

  const isActive = job.status === 'triggered' || job.status === 'in_progress'
  const isTerminalFailed = job.status === 'failed' || job.status === 'rejected'
  const menuItems: import('@/components/shared/action-menu').ActionMenuItem[] = [
    { label: 'Detail', icon: RiInformationLine, onClick: () => setDetailOpen(true) },
  ]

  if (isActive) {
    menuItems.push({
      label: 'Cancel',
      icon: RiStopLine,
      onClick: () => setCancelConfirmOpen(true),
    })
  } else if (isTerminalFailed) {
    menuItems.push({
      label: 'Retry',
      icon: RiPlayLine,
      onClick: handleRetry,
    })
  } else if (job.status === 'success' && job.filePath) {
    menuItems.push({
      label: 'Verify File',
      icon: RiShieldCheckLine,
      onClick: handleVerify,
      disabled: verifying,
    })
  }

  return (
    <>
      <div className="flex items-center gap-1">
        {job.filePath && (
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center justify-center rounded-md text-sm font-medium h-8 w-8 hover:bg-accent hover:text-accent-foreground"
            title="Download backup file"
          >
            {downloading ? (
              <RiLoaderLine className="h-4 w-4 animate-spin" />
            ) : (
              <RiDownload2Line className="h-4 w-4" />
            )}
          </button>
        )}
        <ActionMenu items={menuItems} />
      </div>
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
          return <Badge variant="info">Triggered</Badge>
        case 'in_progress':
          return (
            <Badge variant="info">
              <RiLoaderLine className="h-3 w-3 animate-spin mr-1" />
              In Progress
            </Badge>
          )
        case 'success':
          return <Badge variant="success">Success</Badge>
        case 'failed':
          return <Badge variant="destructive">Failed</Badge>
        case 'rejected':
          return <Badge variant="warning">Rejected</Badge>
        default:
          return <Badge variant="muted">{status}</Badge>
      }
    },
  },
  {
    accessorKey: 'triggeredBy',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Trigger" />,
    cell: ({ row }) => {
      const triggeredBy = row.original.triggeredBy
      if (triggeredBy === 'manual') {
        return <Badge variant="secondary">Manual</Badge>
      }
      if (triggeredBy === 'scheduled') {
        return <Badge variant="info">Scheduled</Badge>
      }
      return <Badge variant="outline">Self</Badge>
    },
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
      if (!error) return <span className="text-muted-foreground">-</span>
      const truncated = error.length > 50 ? `${error.substring(0, 50)}...` : error
      return (
        <span
          title={error}
          className="text-destructive truncate max-w-[250px] inline-block cursor-help"
        >
          {truncated}
        </span>
      )
    },
  },
  {
    id: 'actions',
    enableSorting: false,
    cell: ({ row }) => <BackupRowActions job={row.original} appId={appId} onSuccess={onSuccess} />,
  },
]
