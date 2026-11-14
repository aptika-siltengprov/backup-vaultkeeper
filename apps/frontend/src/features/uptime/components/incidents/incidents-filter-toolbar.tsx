import { Input } from '@/components/ui/input'
import { RiSearchLine } from '@remixicon/react'
import type { UptimeMonitor, UptimeProject } from '../../types/index.js'

export interface IncidentsFilterToolbarProps {
  searchQuery: string
  onSearchQueryChange: (query: string) => void
  statusFilter: string
  onStatusFilterChange: (status: string) => void
  projectFilter: string
  onProjectFilterChange: (projId: string) => void
  monitorFilter: string
  onMonitorFilterChange: (monId: string) => void
  projects: UptimeProject[]
  selectableMonitors: UptimeMonitor[]
}

export function IncidentsFilterToolbar({
  searchQuery,
  onSearchQueryChange,
  statusFilter,
  onStatusFilterChange,
  projectFilter,
  onProjectFilterChange,
  monitorFilter,
  onMonitorFilterChange,
  projects,
  selectableMonitors,
}: IncidentsFilterToolbarProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-1 flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <RiSearchLine className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Search incidents by title..."
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            className="pl-8 h-8 text-xs"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          className="flex h-8 rounded-md border border-input bg-background px-2 py-1 text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="open">Active / Open</option>
          <option value="resolved">Resolved</option>
        </select>

        <select
          aria-label="Filter by project"
          value={projectFilter}
          onChange={(e) => {
            onProjectFilterChange(e.target.value)
            onMonitorFilterChange('all')
          }}
          className="flex h-8 rounded-md border border-input bg-background px-2 py-1 text-xs"
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={String(p.id)}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by monitor"
          value={monitorFilter}
          onChange={(e) => onMonitorFilterChange(e.target.value)}
          className="flex h-8 rounded-md border border-input bg-background px-2 py-1 text-xs"
        >
          <option value="all">All Monitors</option>
          {selectableMonitors.map((m) => (
            <option key={m.id} value={String(m.id)}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
