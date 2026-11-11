import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
          <Badge variant={isRevoked ? 'muted' : 'success'}>
            {isRevoked ? 'Revoked' : 'Active'}
          </Badge>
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
      enableSorting: false,
      cell: ({ row }) => {
        const key = row.original
        const isRevoked = key.revokedAt !== null
        if (isRevoked) return null
        return (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onRevoke?.(key)}
            aria-label={`Revoke key: ${key.label}`}
          >
            <RiAlertLine />
            Revoke
          </Button>
        )
      },
    },
  ]
}
