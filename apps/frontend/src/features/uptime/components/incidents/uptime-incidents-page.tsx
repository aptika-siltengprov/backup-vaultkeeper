import { DataTable } from '@/components/shared/data-table'
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { TableSkeleton } from '@/components/shared/placeholder-states'
import { StatusBadge } from '@/components/shared/status-badge'
import { usePageHeader } from '@/hooks/use-page-header'
import { formatDate } from '@/lib/date'
import { formatIncidentDuration } from '@/lib/formatters'
import { RiAddLine } from '@remixicon/react'
import { Await, Link, useRouter } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import * as React from 'react'
import type { Incident, UptimeMonitor, UptimeProject } from '../../types/index.js'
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

  const monitorMap = React.useMemo(() => {
    const map = new Map<number, UptimeMonitor>()
    for (const m of monitors) map.set(m.id, m)
    return map
  }, [monitors])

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
          const mon = monitorMap.get(inc.monitorId)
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
  }, [initialIncidents, statusFilter, projectFilter, monitorFilter, searchQuery, monitorMap])

  const columns = React.useMemo<ColumnDef<Incident>[]>(
    () => [
      {
        accessorKey: 'status',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
        meta: { className: 'w-24' },
        cell: ({ row }) => (
          <StatusBadge status={row.original.status === 'resolved' ? 'success' : 'destructive'}>
            {row.original.status}
          </StatusBadge>
        ),
      },
      {
        accessorKey: 'severity',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Severity" />,
        meta: { className: 'w-24' },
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
        id: 'monitor',
        header: 'Monitor',
        cell: ({ row }) => {
          const mon = monitorMap.get(row.original.monitorId)
          return (
            <Link
              to="/uptime/monitors/$monitorId"
              params={{ monitorId: String(row.original.monitorId) }}
              className="text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              {row.original.monitorName || mon?.name || `#${row.original.monitorId}`}
            </Link>
          )
        },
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
    ],
    [monitorMap],
  )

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
      <DataTable
        columns={columns}
        data={filteredIncidents}
        getRowId={(row) => String(row.id)}
        emptyMessage="No incidents found."
        toolbar={() => (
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
        )}
      />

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
