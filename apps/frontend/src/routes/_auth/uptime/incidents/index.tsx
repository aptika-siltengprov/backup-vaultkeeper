import { ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDate } from '@/lib/date'
import { fetchUptimeIncidents } from '@/services/fetch-uptime-incidents'
import { fetchUptimeMonitors } from '@/services/fetch-uptime-monitors'
import { fetchUptimeProjects } from '@/services/fetch-uptime-projects'
import type { Incident, UptimeMonitor, UptimeProject } from '@/types/uptime'
import { RiAddLine, RiAlarmWarningLine, RiSearchLine } from '@remixicon/react'
import { Await, createFileRoute, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { CreateIncidentModal } from './-components/create-incident-modal'

export const Route = createFileRoute('/_auth/uptime/incidents/')({
  staticData: {
    breadcrumb: 'Incidents',
  },
  loader: () => {
    const incidentsPromise = fetchUptimeIncidents()
    const projectsPromise = fetchUptimeProjects()
    const monitorsPromise = fetchUptimeMonitors()
    return { incidentsPromise, projectsPromise, monitorsPromise }
  },
  component: IncidentsIndexPage,
  errorComponent: () => (
    <ErrorState message="Failed to load incidents. Please try again." className="rounded-md pt-4" />
  ),
})

export function IncidentsIndexPage() {
  const { incidentsPromise, projectsPromise, monitorsPromise } = Route.useLoaderData() as {
    incidentsPromise: Promise<Incident[]>
    projectsPromise: Promise<UptimeProject[]>
    monitorsPromise: Promise<UptimeMonitor[]>
  }

  return (
    <div className="space-y-6 pt-4">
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
    </div>
  )
}

function formatDurationSeconds(seconds: number | null): string {
  if (seconds === null || seconds === undefined) return 'Ongoing'
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`
}

interface IncidentsContentProps {
  initialIncidents: Incident[]
  projects: UptimeProject[]
  monitors: UptimeMonitor[]
}

function IncidentsContent({ initialIncidents, projects, monitors }: IncidentsContentProps) {
  const router = useRouter()
  const [isModalOpen, setIsModalOpen] = React.useState(false)
  const [statusFilter, setStatusFilter] = React.useState<string>('all')
  const [projectFilter, setProjectFilter] = React.useState<string>('all')
  const [monitorFilter, setMonitorFilter] = React.useState<string>('all')
  const [searchQuery, setSearchQuery] = React.useState<string>('')

  // Filter monitors for selector based on chosen project
  const selectableMonitors = React.useMemo(() => {
    if (projectFilter === 'all') return monitors
    const projId = Number(projectFilter)
    return monitors.filter((m) => m.projectId === projId)
  }, [monitors, projectFilter])

  // Filter incidents list
  const filteredIncidents = React.useMemo(() => {
    return initialIncidents.filter((inc) => {
      // Status filter
      if (statusFilter !== 'all') {
        const isResolved = inc.status === 'resolved'
        if (statusFilter === 'open' && isResolved) return false
        if (statusFilter === 'resolved' && !isResolved) return false
      }

      // Project filter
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

      // Monitor filter
      if (monitorFilter !== 'all') {
        const monId = Number(monitorFilter)
        if (inc.monitorId !== monId) return false
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const titleMatch = (inc.title || inc.cause || '').toLowerCase().includes(q)
        const monitorMatch = (inc.monitorName || '').toLowerCase().includes(q)
        const projectMatch = (inc.projectName || '').toLowerCase().includes(q)
        if (!titleMatch && !monitorMatch && !projectMatch) return false
      }

      return true
    })
  }, [initialIncidents, statusFilter, projectFilter, monitorFilter, searchQuery, monitors])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Incidents</h1>
          <p className="text-xs text-muted-foreground pt-0.5">
            Monitor-level outages, performance degradations, and operational resolution histories.
          </p>
        </div>
        <Button
          onClick={() => setIsModalOpen(true)}
          className="gap-1.5 self-start sm:self-auto"
          aria-label="Open manual incident"
        >
          <RiAddLine className="size-4" />
          Open Incident
        </Button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          {/* Search */}
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <RiSearchLine className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search incidents..."
              className="pl-8 h-9 text-xs"
            />
          </div>

          {/* Status Filter */}
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="all">All Statuses</option>
            <option value="open">Active (Open)</option>
            <option value="resolved">Resolved</option>
          </select>

          {/* Project Filter */}
          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => {
              setProjectFilter(e.target.value)
              setMonitorFilter('all')
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>

          {/* Monitor Filter */}
          <select
            aria-label="Filter by monitor"
            value={monitorFilter}
            onChange={(e) => setMonitorFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="all">All Monitors</option>
            {selectableMonitors.map((m) => (
              <option key={m.id} value={String(m.id)}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-muted-foreground whitespace-nowrap self-end sm:self-center">
          Showing {filteredIncidents.length} of {initialIncidents.length} incidents
        </div>
      </div>

      {/* Incidents Table */}
      <Card>
        <CardContent className="p-0">
          {filteredIncidents.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <RiAlarmWarningLine className="size-8 text-muted-foreground/50 mb-2" />
              <p className="text-sm font-medium">No incidents found</p>
              <p className="text-xs text-muted-foreground pt-0.5">
                {searchQuery || statusFilter !== 'all' || projectFilter !== 'all'
                  ? 'Try clearing active filters to see all fleet incidents.'
                  : 'All fleet monitors are operating normally.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="text-xs">
                    <TableHead>Status</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Affected Monitor</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead className="w-16"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredIncidents.map((incident) => {
                    const isOpen = incident.status === 'open' || incident.status !== 'resolved'
                    return (
                      <TableRow
                        key={incident.id}
                        className="text-xs hover:bg-muted/40 transition-colors"
                      >
                        <TableCell>
                          <Badge
                            variant={isOpen ? 'destructive' : 'success'}
                            size="sm"
                            className="uppercase font-mono"
                          >
                            {incident.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={incident.severity === 'degraded' ? 'warning' : 'destructive'}
                            className="text-xs uppercase font-mono"
                          >
                            {incident.severity || 'down'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-0.5">
                            <span className="font-semibold text-foreground">
                              {incident.title || incident.cause}
                            </span>
                            <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                              {incident.projectName && <span>{incident.projectName}</span>}
                              {incident.serviceName && <span>• {incident.serviceName}</span>}
                              <span>• Source: {incident.source || 'auto'}</span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Link
                            to="/uptime/monitors/$monitorId"
                            params={{ monitorId: String(incident.monitorId) }}
                            className="font-medium text-primary hover:underline"
                          >
                            {incident.monitorName || `Monitor #${incident.monitorId}`}
                          </Link>
                        </TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap font-mono">
                          {formatDate(incident.startedAt)}
                        </TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap font-mono">
                          {formatDurationSeconds(incident.durationSeconds)}
                        </TableCell>
                        <TableCell>
                          <Link
                            to="/uptime/incidents/$incidentId"
                            params={{ incidentId: String(incident.id) }}
                            className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
                          >
                            View &rarr;
                          </Link>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Manual Incident Creation Modal */}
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
