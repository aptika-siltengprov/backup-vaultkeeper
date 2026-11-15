import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DataTable } from '@/components/shared/data-table'
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { HealthBadge } from '@/components/shared/health-badge'
import { StatusBadge } from '@/components/shared/status-badge'
import { formatDate } from '@/lib/date'
import { formatLatency } from '@/lib/formatters'
import { RiArrowDownSLine, RiArrowRightSLine, RiCheckLine, RiCloseLine } from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'
import type { CheckResult } from '../../types/index.js'

export interface MonitorChecksTableProps {
  rawChecks: CheckResult[]
}

const columns: ColumnDef<CheckResult>[] = [
  {
    id: 'expand',
    header: () => null,
    meta: { className: 'w-8 p-2 text-center' },
    cell: ({ row }) => {
      if (!row.getCanExpand()) return null
      const isExpanded = row.getIsExpanded()
      return (
        <Button
          variant="ghost"
          size="sm"
          className="size-6 p-0"
          onClick={row.getToggleExpandedHandler()}
          aria-label={isExpanded ? 'Collapse assertions' : 'Expand assertions'}
        >
          {isExpanded ? (
            <RiArrowDownSLine className="size-4" />
          ) : (
            <RiArrowRightSLine className="size-4" />
          )}
        </Button>
      )
    },
  },
  {
    accessorKey: 'checkedAt',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Time" />,
    cell: ({ row }) => (
      <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
        {formatDate(row.original.checkedAt)}
      </span>
    ),
  },
  {
    accessorKey: 'state',
    header: ({ column }) => <DataTableColumnHeader column={column} title="State" />,
    cell: ({ row }) => <HealthBadge state={row.original.state} />,
  },
  {
    accessorKey: 'statusCode',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status Code" />,
    cell: ({ row }) => (
      <span className="font-mono text-xs font-medium">{row.original.statusCode ?? '—'}</span>
    ),
  },
  {
    accessorKey: 'responseTimeMs',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total Latency" />,
    cell: ({ row }) => (
      <span className="font-mono text-xs font-medium">
        {formatLatency(row.original.responseTimeMs)}
      </span>
    ),
  },
  {
    id: 'diagnostics',
    header: 'Diagnostics / Error',
    cell: ({ row }) => {
      const check = row.original
      const assertions = check.assertionsResult || []
      return (
        <div className="max-w-xs truncate text-xs text-muted-foreground">
          {check.errorMessage ? (
            <span className="text-red-500 font-medium">{check.errorMessage}</span>
          ) : assertions.length > 0 ? (
            <span>
              {assertions.filter((a) => a.passed).length}/{assertions.length} assertions passed
            </span>
          ) : (
            'OK'
          )}
        </div>
      )
    },
  },
]

function renderAssertionsSubRow(check: CheckResult) {
  const assertions = check.assertionsResult || []
  if (assertions.length === 0) return null

  return (
    <div className="space-y-2">
      <div className="text-xs font-semibold text-muted-foreground">
        Evaluated Assertions ({assertions.length}):
      </div>
      <div className="divide-y divide-border/40 rounded-md border bg-card text-xs">
        {assertions.map((a, idx) => (
          <div key={idx} className="flex items-center justify-between p-2">
            <div className="flex items-center gap-2">
              {a.passed ? (
                <RiCheckLine className="size-4 text-emerald-500" />
              ) : (
                <RiCloseLine className="size-4 text-red-500" />
              )}
              <Badge variant="outline" className="text-xs font-mono">
                {a.type}
              </Badge>
              <span className="text-xs text-foreground font-medium">
                {a.message || (a.passed ? 'Assertion passed' : 'Assertion failed')}
              </span>
            </div>
            <StatusBadge status={a.passed ? 'success' : 'destructive'} size="sm">
              {a.passed ? 'PASSED' : 'FAILED'}
            </StatusBadge>
          </div>
        ))}
      </div>
    </div>
  )
}

export function MonitorChecksTable({ rawChecks }: MonitorChecksTableProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Check Cycles</CardTitle>
        <CardDescription>
          Individual check cycle executions and assertion evaluation outcomes
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          data={rawChecks}
          pageSize={10}
          getRowId={(row) => String(row.id)}
          getRowCanExpand={(row) => (row.original.assertionsResult?.length ?? 0) > 0}
          renderSubRow={(row) => renderAssertionsSubRow(row.original)}
          emptyMessage="No check cycles recorded yet."
        />
      </CardContent>
    </Card>
  )
}
