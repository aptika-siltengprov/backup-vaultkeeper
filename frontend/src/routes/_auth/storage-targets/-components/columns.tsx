import { ActionMenu } from '@/components/shared/action-menu'
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import type { StorageTarget } from '@/types'
import { RiDeleteBinLine, RiEditLine, RiLinkUnlinkM } from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'

function RowActions({
  target,
  onEdit,
  onDelete,
  onTest,
  testingId,
}: {
  target: StorageTarget
  onEdit: (target: StorageTarget) => void
  onDelete: (target: StorageTarget) => void
  onTest: (target: StorageTarget) => void
  testingId?: number
}) {
  const isTesting = testingId === target.id
  return (
    <ActionMenu
      items={[
        {
          label: 'Edit',
          icon: RiEditLine,
          onClick: () => onEdit(target),
        },
        {
          label: 'Delete',
          icon: RiDeleteBinLine,
          onClick: () => onDelete(target),
          variant: 'destructive',
        },
        {
          label: 'Test Connection',
          icon: RiLinkUnlinkM,
          onClick: () => onTest(target),
          loading: isTesting,
        },
      ]}
    />
  )
}

export const getColumns = (
  onEdit: (target: StorageTarget) => void,
  onDelete: (target: StorageTarget) => void,
  onTest: (target: StorageTarget) => void,
  testingId?: number,
): ColumnDef<StorageTarget>[] => [
  {
    accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" />,
    cell: ({ row }) => {
      return <span className="font-medium text-foreground">{row.original.name}</span>
    },
  },
  {
    accessorKey: 'type',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Type" />,
    cell: ({ row }) => {
      const type = row.original.type
      const label = type === 's3' ? 'S3' : type === 'local' ? 'Local' : 'SFTP'
      return <Badge variant="secondary">{label}</Badge>
    },
  },
  {
    accessorKey: 'status',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const status = row.original.status
      const isActive = status === 'active'
      return (
        <Badge variant={isActive ? 'success' : 'muted'}>{isActive ? 'Active' : 'Inactive'}</Badge>
      )
    },
  },
  {
    id: 'location',
    header: 'Location',
    enableSorting: false,
    cell: ({ row }) => {
      const target = row.original
      if (target.type === 's3') {
        const endpoint = target.s3Endpoint?.replace(/https?:\/\//, '') || ''
        const bucket = target.s3Bucket || ''
        return (
          <span className="font-mono text-xs text-muted-foreground">{`${endpoint}/${bucket}`}</span>
        )
      }
      if (target.type === 'local') {
        return (
          <span className="font-mono text-xs text-muted-foreground">{target.localPath || ''}</span>
        )
      }
      if (target.type === 'sftp') {
        const host = target.sftpHost || ''
        const port = target.sftpPort || 22
        const path = target.sftpPath || ''
        const location = `${host}:${port}${path.startsWith('/') ? '' : '/'}${path}`
        return <span className="font-mono text-xs text-muted-foreground">{location}</span>
      }
      return null
    },
  },
  {
    accessorKey: 'description',
    header: 'Description',
    enableSorting: false,
    cell: ({ row }) => {
      const description = row.original.description
      return (
        <span
          title={description || ''}
          className="truncate max-w-xs block text-xs text-muted-foreground"
        >
          {description || '-'}
        </span>
      )
    },
  },
  {
    id: 'actions',
    enableSorting: false,
    cell: ({ row }) => {
      return (
        <RowActions
          target={row.original}
          onEdit={onEdit}
          onDelete={onDelete}
          onTest={onTest}
          testingId={testingId}
        />
      )
    },
  },
]
