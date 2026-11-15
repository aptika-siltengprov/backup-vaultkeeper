import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DataTable } from '@/components/shared/data-table'
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { formatDate } from '@/lib/date'
import { formatIncidentDuration } from '@/lib/formatters'
import { Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import type { Incident } from '../../types/index.js'

export interface MonitorIncidentsTableProps {
  incidents: Incident[]
}

const columns: ColumnDef<Incident>[] = [
  {
    accessorKey: 'status',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => (
      <StatusBadge
        status={row.original.status === 'resolved' ? 'success' : 'destructive'}
        size="sm"
      >
        {row.original.status}
      </StatusBadge>
    ),
  },
  {
    accessorKey: 'severity',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Severity" />,
    cell: ({ row }) => (
      <StatusBadge
        status={row.original.severity === 'degraded' ? 'warning' : 'destructive'}
        className="text-xs uppercase font-mono"
      >
        {row.original.severity || 'down'}
      </StatusBadge>
    ),
  },
  {
    id: 'title',
    accessorFn: (row) => row.title || row.cause,
    header: 'Title / Cause',
    cell: ({ row }) => (
      <span className="text-xs font-medium">{row.original.title || row.original.cause}</span>
    ),
  },
  {
    accessorKey: 'startedAt',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Started" />,
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {formatDate(row.original.startedAt)}
      </span>
    ),
  },
  {
    accessorKey: 'durationSeconds',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Duration" />,
    cell: ({ row }) => (
      <span className="font-mono text-xs text-muted-foreground">
        {formatIncidentDuration(row.original.durationSeconds, '—')}
      </span>
    ),
  },
  {
    id: 'actions',
    header: () => null,
    cell: ({ row }) => (
      <Link
        to="/uptime/incidents/$incidentId"
        params={{ incidentId: String(row.original.id) }}
        className="text-xs font-medium text-primary hover:underline"
      >
        View
      </Link>
    ),
  },
]

export function MonitorIncidentsTable({ incidents }: MonitorIncidentsTableProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Incident History</CardTitle>
          <CardDescription>
            Past degradation and downtime incidents scoped to this monitor
          </CardDescription>
        </div>
        <Link
          to="/uptime/incidents"
          className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          all incidents &rarr;
        </Link>
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          data={incidents}
          pageSize={10}
          getRowId={(row) => String(row.id)}
          emptyMessage="No incidents recorded for this monitor."
        />
      </CardContent>
    </Card>
  )
}
