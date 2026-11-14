import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { TableActions } from '@/components/shared/table-actions'
import { formatDate, formatRelativeTime } from '@/lib/date'
import type { AppKeyMetadata } from '@/types'
import { RiAlertLine } from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'

export function getBaseKeyColumns<T extends AppKeyMetadata>(
  onRevoke?: (key: T) => void,
): ColumnDef<T>[] {
  return [
    {
      accessorKey: 'label',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Label" />,
    },
    {
      accessorKey: 'keyPrefix',
      header: 'Key Prefix',
      enableSorting: false,
      cell: ({ row }) => {
        const prefix = row.original.keyPrefix
        return <code className="font-mono text-xs">{prefix}...</code>
      },
    },
    {
      id: 'status',
      header: 'Status',
      enableSorting: false,
      cell: ({ row }) => {
        const isRevoked = row.original.revokedAt !== null
        return (
          <StatusBadge status={isRevoked ? 'muted' : 'success'}>
            {isRevoked ? 'Revoked' : 'Active'}
          </StatusBadge>
        )
      },
    },
    {
      accessorKey: 'lastUsedAt',
      header: 'Last Used',
      enableSorting: false,
      cell: ({ row }) => {
        const lastUsed = row.original.lastUsedAt
        if (!lastUsed) return <span className="text-xs text-muted-foreground">Never</span>
        return (
          <span title={lastUsed} className="text-xs text-muted-foreground">
            {formatRelativeTime(lastUsed)}
          </span>
        )
      },
    },
    {
      accessorKey: 'createdAt',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Created" />,
      cell: ({ row }) => {
        const created = row.original.createdAt
        return <span className="text-xs">{formatDate(created)}</span>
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
        const key = row.original
        const isRevoked = key.revokedAt !== null
        if (isRevoked) return null
        return (
          <TableActions
            actions={[
              {
                key: 'revoke',
                label: 'Revoke',
                icon: RiAlertLine,
                variant: 'danger',
                onClick: () => onRevoke?.(key),
              },
            ]}
            row={key}
            mode="normal"
          />
        )
      },
    },
  ]
}
