import { PageWrapper } from '@/components/shared/page-wrapper'
import { EmptyState, TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDate } from '@/lib/date'
import { formatIncidentDuration } from '@/lib/formatters'
import type { Incident, UptimeMonitor, UptimeProject } from '../../types/index.js'
import { RiAddLine } from '@remixicon/react'
import { Await, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { CreateIncidentModal } from './create-incident-modal.js'
import { IncidentsFilterToolbar } from './incidents-filter-toolbar.js'

export interface UptimeIncidentsPageProps {
  incidentsPromise: Promise<Incident[]>
  projectsPromise: Promise<UptimeProject[]>
  monitorsPromise: Promise<UptimeMonitor[]>
}

export function UptimeIncidentsPage({
  incidentsPromise,
  projectsPromise,
  monitorsPromise,
}: UptimeIncidentsPageProps) {
  return (
    <PageWrapper>
      <Await
        promise={Promise.all([incidentsPromise, projectsPromise, monitorsPromise])}
        fallback={
          <TableSkeleton rowCount={6} columnWidths={['w-24', 'w-24', 'w-64', 'w-32', 'w-32']} />
        }
      >
        {([incidents, projects, monitors]) => (
          <IncidentsContent initialIncidents={incidents} projects={projects} monitors={monitors} />
        )}
      </Await>
    </PageWrapper>
  )
}

function IncidentsContent({
  initialIncidents,
  projects,
  monitors,
}: {
  initialIncidents: Incident[]
  projects: UptimeProject[]
  monitors: UptimeMonitor[]
}) {
  const router = useRouter()
  const [isModalOpen, setIsModalOpen] = React.useState(false)
  const [statusFilter, setStatusFilter] = React.useState<string>('all')
  const [projectFilter, setProjectFilter] = React.useState<string>('all')
  const [monitorFilter, setMonitorFilter] = React.useState<string>('all')
  const [searchQuery, setSearchQuery] = React.useState<string>('')

  const selectableMonitors = React.useMemo(() => {
    if (projectFilter === 'all') return monitors
    const projId = Number(projectFilter)
    return monitors.filter((m) => m.projectId === projId)
  }, [monitors, projectFilter])

  const filteredIncidents = React.useMemo(() => {
    return initialIncidents.filter((inc) => {
      if (statusFilter !== 'all') {
        const isResolved = inc.status === 'resolved'
        if (statusFilter === 'open' && isResolved) return false
        if (statusFilter === 'resolved' && !isResolved) return false
      }

      if (projectFilter !== 'all') {
        const projId = Number(projectFilter)
        if (inc.projectId !== undefined && inc.projectId !== projId) {
          return false
        }
        if (inc.projectId === undefined) {
          const mon = monitors.find((m) => m.id === inc.monitorId)
          if (mon && mon.projectId !== projId) return false
        }
      }

      if (monitorFilter !== 'all') {
        const monId = Number(monitorFilter)
        if (inc.monitorId !== monId) return false
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim()
        const titleMatch = inc.title?.toLowerCase().includes(query)
        const causeMatch = inc.cause?.toLowerCase().includes(query)
        if (!titleMatch && !causeMatch) return false
      }

      return true
    })
  }, [initialIncidents, statusFilter, projectFilter, monitorFilter, searchQuery, monitors])

  usePageHeader({
    title: 'Incidents',
    description:
      'Monitor-level incidents, performance degradations, and operational resolution histories',
    action: {
      label: 'Open Incident',
      ariaLabel: 'Open manual incident',
      icon: <RiAddLine />,
      onClick: () => setIsModalOpen(true),
    },
  })

  return (
    <div className="space-y-4">
      <IncidentsFilterToolbar
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        projectFilter={projectFilter}
        onProjectFilterChange={setProjectFilter}
        monitorFilter={monitorFilter}
        onMonitorFilterChange={setMonitorFilter}
        projects={projects}
        selectableMonitors={selectableMonitors}
      />

      <Card>
        <CardContent className="p-0">
          {filteredIncidents.length === 0 ? (
            <EmptyState message="No incidents found." className="py-8" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead className="w-24">Status</TableHead>
                  <TableHead className="w-24">Severity</TableHead>
                  <TableHead>Title / Cause</TableHead>
                  <TableHead>Monitor</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead className="w-20 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredIncidents.map((incident) => {
                  const mon = monitors.find((m) => m.id === incident.monitorId)
                  return (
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
                          {incident.severity}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="font-medium">
                        <Link
                          to="/uptime/incidents/$incidentId"
                          params={{ incidentId: String(incident.id) }}
                          className="hover:underline text-foreground"
                        >
                          {incident.title || incident.cause}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {mon?.name ?? `Monitor #${incident.monitorId}`}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {formatDate(incident.startedAt)}
                      </TableCell>
                      <TableCell className="font-mono text-muted-foreground">
                        {formatIncidentDuration(incident.durationSeconds, 'Active')}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          to="/uptime/incidents/$incidentId"
                          params={{ incidentId: String(incident.id) }}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Details
                        </Link>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <CreateIncidentModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        monitors={monitors}
        onSuccess={async () => {
          setIsModalOpen(false)
          await router.invalidate()
        }}
      />
    </div>
  )
}
