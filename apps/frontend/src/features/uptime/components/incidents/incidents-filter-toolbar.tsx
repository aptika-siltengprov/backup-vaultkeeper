import { FilterPill } from '@/components/shared/filter-pill'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'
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

const STATUS_OPTIONS = [
  { value: 'open', label: 'Active / Open' },
  { value: 'resolved', label: 'Resolved' },
]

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
  const projectOptions = projects.map((p) => ({
    value: String(p.id),
    label: p.name,
  }))

  const monitorOptions = selectableMonitors.map((m) => ({
    value: String(m.id),
    label: m.name,
  }))

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-1 flex-wrap items-center gap-2">
        <SearchFilterPill
          value={searchQuery}
          onChange={onSearchQueryChange}
          placeholder="Search incidents by title..."
          title="Search incidents"
        />

        <FilterPill
          title="Filter by status"
          mode="single"
          options={STATUS_OPTIONS}
          value={statusFilter === 'all' ? '' : statusFilter}
          onChange={(val) => onStatusFilterChange(val || 'all')}
        />

        <FilterPill
          title="Filter by project"
          mode="single"
          options={projectOptions}
          value={projectFilter === 'all' ? '' : projectFilter}
          onChange={(val) => {
            onProjectFilterChange(val || 'all')
            onMonitorFilterChange('all')
          }}
        />

        <FilterPill
          title="Filter by monitor"
          mode="single"
          options={monitorOptions}
          value={monitorFilter === 'all' ? '' : monitorFilter}
          onChange={(val) => onMonitorFilterChange(val || 'all')}
        />
      </div>
    </div>
  )
}
