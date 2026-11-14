import { StatusBadge } from '@/components/shared/status-badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { EmptyState } from '@/components/shared/placeholder-states'
import { formatDate } from '@/lib/date'
import { formatIncidentDuration } from '@/lib/formatters'
import { Link } from '@tanstack/react-router'
import type { Incident } from '../../types/index.js'

export interface MonitorIncidentsTableProps {
  incidents: Incident[]
}

export function MonitorIncidentsTable({ incidents }: MonitorIncidentsTableProps) {
  return (
    <Card>
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-sm font-semibold">Incident History</CardTitle>
          <CardDescription className="text-xs">
            Past degradation and downtime incidents scoped to this monitor
          </CardDescription>
        </div>
        <Link
          to="/uptime/incidents"
          className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          All Incidents &rarr;
        </Link>
      </CardHeader>
      <CardContent className="p-0">
        {incidents.length === 0 ? (
          <EmptyState message="No incidents recorded for this monitor." className="p-6" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="text-xs">
                <TableHead>Status</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Title / Cause</TableHead>
                <TableHead>Started</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead className="w-16"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {incidents.map((incident) => (
                <TableRow key={incident.id} className="text-xs">
                  <TableCell>
                    <StatusBadge
                      status={incident.status === 'resolved' ? 'success' : 'destructive'}
                      size="sm"
                    >
                      {incident.status}
                    </StatusBadge>
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={incident.severity === 'degraded' ? 'warning' : 'destructive'}
                      className="text-xs uppercase font-mono"
                    >
                      {incident.severity || 'down'}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="font-medium">{incident.title || incident.cause}</TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {formatDate(incident.startedAt)}
                  </TableCell>
                  <TableCell className="font-mono text-muted-foreground">
                    {formatIncidentDuration(incident.durationSeconds, '—')}
                  </TableCell>
                  <TableCell>
                    <Link
                      to="/uptime/incidents/$incidentId"
                      params={{ incidentId: String(incident.id) }}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      View
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
