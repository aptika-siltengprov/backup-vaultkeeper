import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatTimeAgo } from '@/lib/date'
import type { GlobalAppKey } from '@/types'
import type { ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'

function formatDate(dateStr: string): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(dateStr))
}

export const getColumns = (onRevoke?: (key: GlobalAppKey) => void): ColumnDef<GlobalAppKey>[] => [
  {
    accessorKey: 'appName',
    header: ({ column }) => <DataTableColumnHeader column={column} title="App" />,
    cell: ({ row }) => {
      const appName = row.original.appName
      const appId = row.original.appId
      return (
        <Link
          to="/apps/$appId"
          params={{ appId: String(appId) }}
          className="font-medium text-primary hover:underline"
        >
          {appName}
        </Link>
      )
    },
  },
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
        <Badge variant={isRevoked ? 'muted' : 'success'}>{isRevoked ? 'Revoked' : 'Active'}</Badge>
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
          {formatTimeAgo(lastUsed)}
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
          variant="ghost"
          size="sm"
          className="h-6 text-xs text-destructive hover:text-destructive"
          onClick={() => onRevoke?.(key)}
          aria-label={`Revoke key: ${key.label}`}
        >
          Revoke
        </Button>
      )
    },
  },
]
