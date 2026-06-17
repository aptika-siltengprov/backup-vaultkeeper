import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { AppKeyMetadata } from '@/types'
import type { ColumnDef } from '@tanstack/react-table'

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return 'Never'

  const now = Date.now()
  const then = new Date(dateStr).getTime()
  const diffMs = now - then
  const diffSeconds = Math.floor(diffMs / 1000)

  if (diffSeconds < 60) return 'Just now'
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  const diffMonths = Math.floor(diffDays / 30)
  return `${diffMonths}mo ago`
}

function formatDate(dateStr: string): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(dateStr))
}

export const getColumns = (
  onRevoke?: (key: AppKeyMetadata) => void,
): ColumnDef<AppKeyMetadata>[] => [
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
      return <span className="text-muted-foreground text-xs">{timeAgo(lastUsed)}</span>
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
        >
          Revoke
        </Button>
      )
    },
  },
]
