import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { TableActions } from '@/components/shared/table-actions'
import { formatDate, formatRelativeTime } from '@/lib/date'
import type { AgentKeyMetadata } from '../../types/agent-key'
import { RiAlertLine } from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'

export function getAgentKeyColumns(
  onRevoke: (key: AgentKeyMetadata) => void,
): ColumnDef<AgentKeyMetadata>[] {
  return [
    {
      accessorKey: 'label',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Label" />,
    },
    {
      accessorKey: 'key_prefix',
      header: 'Key Prefix',
      enableSorting: false,
      cell: ({ row }) => <code className="font-mono text-xs">{row.original.key_prefix}...</code>,
    },
    {
      id: 'scope',
      header: 'Project Scope',
      enableSorting: false,
      cell: ({ row }) => {
        const projectIds = row.original.project_ids
        if (!projectIds || projectIds.length === 0) {
          return <span className="text-xs text-muted-foreground">All active projects</span>
        }
        return (
          <span className="text-xs">
            {projectIds.length} {projectIds.length === 1 ? 'project' : 'projects'}
          </span>
        )
      },
    },
    {
      id: 'rateLimit',
      header: 'Rate Limit',
      enableSorting: false,
      cell: ({ row }) => {
        const { rate_limit_max: max, rate_limit_window_seconds: windowSec } = row.original
        if (max === null) {
          return <span className="text-xs text-muted-foreground">Default (2000 / 900s)</span>
        }
        return (
          <span className="font-mono text-xs">
            {max} / {windowSec ?? 900}s
          </span>
        )
      },
    },
    {
      id: 'status',
      header: 'Status',
      enableSorting: false,
      cell: ({ row }) => {
        const isRevoked = row.original.revoked_at !== null
        const isExpired = new Date(row.original.expires_at).getTime() <= Date.now()
        if (isRevoked) {
          return <StatusBadge status="muted">Revoked</StatusBadge>
        }
        if (isExpired) {
          return <StatusBadge status="warning">Expired</StatusBadge>
        }
        return <StatusBadge status="success">Active</StatusBadge>
      },
    },
    {
      accessorKey: 'expires_at',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Expires" />,
      cell: ({ row }) => (
        <span title={row.original.expires_at} className="text-xs text-muted-foreground">
          {formatDate(row.original.expires_at)}
        </span>
      ),
    },
    {
      accessorKey: 'last_used_at',
      header: 'Last Used',
      enableSorting: false,
      cell: ({ row }) => {
        const lastUsed = row.original.last_used_at
        if (!lastUsed) return <span className="text-xs text-muted-foreground">Never</span>
        return (
          <span title={lastUsed} className="text-xs text-muted-foreground">
            {formatRelativeTime(lastUsed)}
          </span>
        )
      },
    },
    {
      id: 'actions',
      enableSorting: false,
      meta: { className: 'w-1 text-right' },
      cell: ({ row }) => {
        const key = row.original
        if (key.revoked_at !== null) return null
        return (
          <TableActions
            row={key}
            actions={[
              {
                key: 'revoke',
                label: 'Revoke',
                icon: RiAlertLine,
                variant: 'danger',
                onClick: () => onRevoke(key),
              },
            ]}
          />
        )
      },
    },
  ]
}
