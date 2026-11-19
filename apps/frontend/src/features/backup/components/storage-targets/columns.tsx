import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { TableActions } from '@/components/shared/table-actions'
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
    <TableActions
      row={target}
      actions={[
        {
          key: 'test-connection',
          label: isTesting ? 'Testing Connection...' : 'Test Connection',
          icon: RiLinkUnlinkM,
          disabled: isTesting || target.type === 'sftp',
          onClick: (item) => onTest(item),
        },
        {
          key: 'edit',
          label: 'Edit',
          icon: RiEditLine,
          disabled: target.type === 'sftp',
          onClick: (item) => onEdit(item),
        },
        {
          key: 'delete',
          label: 'Delete',
          icon: RiDeleteBinLine,
          variant: 'danger',
          onClick: (item) => onDelete(item),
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
    accessorKey: 'id',
    header: ({ column }) => <DataTableColumnHeader column={column} title="ID" />,
    cell: ({ row }) => (
      <span className="font-mono text-xs text-muted-foreground">{row.original.id}</span>
    ),
  },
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
      if (row.original.type === 'sftp') {
        return <StatusBadge status="muted">Disabled</StatusBadge>
      }
      const status = row.original.status
      const isActive = status === 'active'
      return (
        <StatusBadge status={isActive ? 'success' : 'muted'}>
          {isActive ? 'Active' : 'Inactive'}
        </StatusBadge>
      )
    },
  },
  {
    id: 'location',
    header: 'Location',
    enableSorting: false,
    cell: ({ row }) => {
      const target = row.original
      switch (target.type) {
        case 's3': {
          const endpoint = target.s3Endpoint.replace(/https?:\/\//, '')
          return (
            <span className="font-mono text-xs text-muted-foreground">
              {`${endpoint}/${target.s3Bucket}`}
            </span>
          )
        }
        case 'local':
          return <span className="font-mono text-xs text-muted-foreground">{target.localPath}</span>
        case 'sftp': {
          const location = `${target.sftpHost}:${target.sftpPort}${target.sftpPath.startsWith('/') ? '' : '/'}${target.sftpPath}`
          return <span className="font-mono text-xs text-muted-foreground">{location}</span>
        }
      }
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
    header: 'Actions',
    enableSorting: false,
    meta: {
      className: 'w-1 text-right',
    },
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
