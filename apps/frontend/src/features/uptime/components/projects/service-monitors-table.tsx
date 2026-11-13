import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatRelativeTime } from '@/lib/date'
import type { UptimeMonitor } from '../../types/index.js'
import { Link } from '@tanstack/react-router'
import { HealthBadge } from '../shared/health-badge.js'

interface ServiceMonitorsTableProps {
  monitors: UptimeMonitor[]
}

export function ServiceMonitorsTable({ monitors }: ServiceMonitorsTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-[30%]">Monitor</TableHead>
          <TableHead className="w-[15%]">Type</TableHead>
          <TableHead className="w-[15%]">State</TableHead>
          <TableHead className="w-[15%]">Criticality</TableHead>
          <TableHead className="w-[12%]">Response Time</TableHead>
          <TableHead className="w-[13%]">Last Check</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {monitors.map((monitor) => {
          const lastCheckAge = monitor.lastCheckAt
            ? formatRelativeTime(monitor.lastCheckAt) || 'just now'
            : 'Never'
          const responseTime = monitor.responseTimeMs != null ? `${monitor.responseTimeMs} ms` : '-'

          const targetDisplay =
            monitor.targetUrl ||
            (monitor.targetHost
              ? `${monitor.targetHost}${monitor.targetPort ? `:${monitor.targetPort}` : ''}`
              : null)

          return (
            <TableRow key={monitor.id}>
              <TableCell className="font-medium text-xs">
                <div className="flex flex-col">
                  <Link
                    to="/uptime/monitors/$monitorId"
                    params={{ monitorId: String(monitor.id) }}
                    className="hover:underline text-primary"
                  >
                    {monitor.name}
                  </Link>
                  {targetDisplay ? (
                    <span className="text-[11px] text-muted-foreground truncate">
                      {targetDisplay}
                    </span>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="text-xs uppercase font-mono text-muted-foreground">
                {monitor.type}
              </TableCell>
              <TableCell>
                <HealthBadge state={monitor.state} />
              </TableCell>
              <TableCell>
                {monitor.isCritical ? (
                  <Badge
                    variant="outline"
                    className="border-destructive/30 text-destructive bg-destructive/10"
                  >
                    Critical
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-muted-foreground border-border">
                    Non-critical
                  </Badge>
                )}
              </TableCell>
              <TableCell className="text-xs font-mono">{responseTime}</TableCell>
              <TableCell className="text-xs text-muted-foreground">{lastCheckAge}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
