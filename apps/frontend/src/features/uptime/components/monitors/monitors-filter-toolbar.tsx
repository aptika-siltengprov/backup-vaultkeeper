import { Button } from '@/components/ui/button'
import { FilterPill } from '@/components/shared/filter-pill'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'
import { RiLayoutGridLine, RiTableLine } from '@remixicon/react'
import type { UptimeProject } from '../../types/index.js'

export interface MonitorsFilterToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  stateFilter: string
  onStateFilterChange: (value: string) => void
  typeFilter: string
  onTypeFilterChange: (value: string) => void
  projectFilter: string
  onProjectFilterChange: (value: string) => void
  serviceFilter: string
  onServiceFilterChange: (value: string) => void
  envFilter: string
  onEnvFilterChange: (value: string) => void
  tagFilter: string
  onTagFilterChange: (value: string) => void
  viewMode: 'table' | 'card'
  onViewModeChange: (mode: 'table' | 'card') => void
  projects: UptimeProject[]
  environments: string[]
  availableTags: string[]
}

const STATE_OPTIONS = [
  { value: 'UP', label: 'UP' },
  { value: 'DEGRADED', label: 'DEGRADED' },
  { value: 'DOWN', label: 'DOWN' },
  { value: 'UNKNOWN', label: 'UNKNOWN' },
  { value: 'PAUSED', label: 'PAUSED' },
]

const TYPE_OPTIONS = [
  { value: 'http', label: 'HTTP' },
  { value: 'tcp', label: 'TCP' },
  { value: 'dns', label: 'DNS' },
  { value: 'ssl', label: 'SSL' },
]

export function MonitorsFilterToolbar({
  search,
  onSearchChange,
  stateFilter,
  onStateFilterChange,
  typeFilter,
  onTypeFilterChange,
  projectFilter,
  onProjectFilterChange,
  serviceFilter,
  onServiceFilterChange,
  envFilter,
  onEnvFilterChange,
  tagFilter,
  onTagFilterChange,
  viewMode,
  onViewModeChange,
  projects,
  environments,
  availableTags,
}: MonitorsFilterToolbarProps) {
  const selectedProject = projects.find((p) => String(p.id) === projectFilter)
  const servicesList = selectedProject?.services || []

  const projectOptions = projects.map((p) => ({
    value: String(p.id),
    label: p.name,
  }))

  const serviceOptions = servicesList.map((s) => ({
    value: String(s.id),
    label: s.name,
  }))

  const envOptions = environments.map((env) => ({
    value: env,
    label: env,
  }))

  const tagOptions = availableTags.map((tag) => ({
    value: tag,
    label: tag,
  }))

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2 flex-1">
        <SearchFilterPill
          value={search}
          onChange={onSearchChange}
          placeholder="Search monitors by name or target..."
          title="Search monitors"
        />

        <FilterPill
          title="Filter by State"
          mode="single"
          options={STATE_OPTIONS}
          value={stateFilter === 'ALL' ? '' : stateFilter}
          onChange={(val) => onStateFilterChange(val || 'ALL')}
        />

        <FilterPill
          title="Filter by Type"
          mode="single"
          options={TYPE_OPTIONS}
          value={typeFilter === 'ALL' ? '' : typeFilter}
          onChange={(val) => onTypeFilterChange(val || 'ALL')}
        />

        <FilterPill
          title="Filter by Project"
          mode="single"
          options={projectOptions}
          value={projectFilter === 'ALL' ? '' : projectFilter}
          onChange={(val) => {
            onProjectFilterChange(val || 'ALL')
            onServiceFilterChange('ALL')
          }}
        />

        {projectFilter !== 'ALL' && serviceOptions.length > 0 && (
          <FilterPill
            title="Filter by Service"
            mode="single"
            options={serviceOptions}
            value={serviceFilter === 'ALL' ? '' : serviceFilter}
            onChange={(val) => onServiceFilterChange(val || 'ALL')}
          />
        )}

        {envOptions.length > 0 && (
          <FilterPill
            title="Filter by Environment"
            mode="single"
            options={envOptions}
            value={envFilter === 'ALL' ? '' : envFilter}
            onChange={(val) => onEnvFilterChange(val || 'ALL')}
          />
        )}

        {tagOptions.length > 0 && (
          <FilterPill
            title="Filter by Tag"
            mode="single"
            options={tagOptions}
            value={tagFilter === 'ALL' ? '' : tagFilter}
            onChange={(val) => onTagFilterChange(val || 'ALL')}
          />
        )}
      </div>

      <div className="inline-flex rounded-md border p-0.5 bg-muted/40 shrink-0">
        <Button
          type="button"
          variant={viewMode === 'table' ? 'secondary' : 'ghost'}
          size="icon-sm"
          aria-label="Table view"
          onClick={() => onViewModeChange('table')}
          className="h-7 w-7"
        >
          <RiTableLine className="size-4" />
        </Button>
        <Button
          type="button"
          variant={viewMode === 'card' ? 'secondary' : 'ghost'}
          size="icon-sm"
          aria-label="Card view"
          onClick={() => onViewModeChange('card')}
          className="h-7 w-7"
        >
          <RiLayoutGridLine className="size-4" />
        </Button>
      </div>
    </div>
  )
}
