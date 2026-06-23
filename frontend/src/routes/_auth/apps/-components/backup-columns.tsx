import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import type { BackupJob } from '@/types'
import { RiLoaderLine, RiPlayLine, RiStopLine } from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'
import { ActionMenu } from '@/components/shared/action-menu'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { formatBytes, formatDuration } from '@/lib/formatters'
import { formatRelativeTime } from '@/lib/date'
import { triggerBackup } from '@/services/trigger-backup'
import { cancelBackupJob } from '@/services/cancel-backup-job'
import { toast } from 'sonner'
import * as React from 'react'

interface BackupRowActionsProps {
  job: BackupJob
  appId: number
  onSuccess?: () => void
}

function BackupRowActions({ job, appId, onSuccess }: BackupRowActionsProps) {
  const [loading, setLoading] = React.useState(false)
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false)
  const abortControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  const handleRetry = async () => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = new AbortController()
    setLoading(true)

    try {
      const result = await triggerBackup(appId, job.storageTargetId, {
        signal: abortControllerRef.current.signal,
      })

      if (result.success) {
        toast.success('Backup triggered successfully')
        onSuccess?.()
      } else {
        toast.error(result.error || 'Failed to trigger backup')
      }
    } catch {
      toast.error('Failed to trigger backup')
    } finally {
      abortControllerRef.current = null
      setLoading(false)
    }
  }

  const handleCancel = async () => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = new AbortController()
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
      abortControllerRef.current = null
      setLoading(false)
    }
  }

  const isActive = job.status === 'triggered' || job.status === 'in_progress'
  const isTerminalFailed = job.status === 'failed' || job.status === 'rejected'

  if (!isActive && !isTerminalFailed) {
    return null
  }

  return (
    <>
      <ActionMenu
        items={
          isActive
            ? [
                {
                  label: 'Cancel',
                  icon: RiStopLine,
                  onClick: () => setCancelConfirmOpen(true),
                  loading,
                },
              ]
            : [
                {
                  label: 'Retry',
                  icon: RiPlayLine,
                  onClick: handleRetry,
                  loading,
                },
              ]
        }
      />
      <ConfirmDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title="Cancel Backup"
        description="Are you sure you want to cancel this backup job?"
        confirmText="Cancel Job"
        onConfirm={handleCancel}
        loading={loading}
      />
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
