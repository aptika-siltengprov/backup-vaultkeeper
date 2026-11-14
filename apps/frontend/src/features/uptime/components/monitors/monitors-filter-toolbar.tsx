import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RiLayoutGridLine, RiSearchLine, RiTableLine } from '@remixicon/react'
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

  return (
    <div className="flex flex-col sm:flex-row gap-2.5">
      <div className="relative flex-1">
        <RiSearchLine className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          type="text"
          placeholder="Search monitors by name or target..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-8 h-8 text-xs"
          aria-label="Search monitors"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter by State"
          value={stateFilter}
          onChange={(e) => onStateFilterChange(e.target.value)}
          className="flex h-8 rounded-md border border-input bg-background px-2 py-1 text-xs"
        >
          <option value="ALL">All States</option>
          <option value="UP">UP</option>
          <option value="DEGRADED">DEGRADED</option>
          <option value="DOWN">DOWN</option>
          <option value="UNKNOWN">UNKNOWN</option>
          <option value="PAUSED">PAUSED</option>
        </select>

        <select
          aria-label="Filter by Type"
          value={typeFilter}
          onChange={(e) => onTypeFilterChange(e.target.value)}
          className="flex h-8 rounded-md border border-input bg-background px-2 py-1 text-xs"
        >
          <option value="ALL">All Types</option>
          <option value="http">HTTP</option>
          <option value="tcp">TCP</option>
          <option value="dns">DNS</option>
          <option value="ssl">SSL</option>
        </select>

        <select
          aria-label="Filter by Project"
          value={projectFilter}
          onChange={(e) => {
            onProjectFilterChange(e.target.value)
            onServiceFilterChange('ALL')
          }}
          className="flex h-8 rounded-md border border-input bg-background px-2 py-1 text-xs max-w-[140px]"
        >
          <option value="ALL">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={String(p.id)}>
              {p.name}
            </option>
          ))}
        </select>

        {projectFilter !== 'ALL' && servicesList.length > 0 && (
          <select
            aria-label="Filter by Service"
            value={serviceFilter}
            onChange={(e) => onServiceFilterChange(e.target.value)}
            className="flex h-8 rounded-md border border-input bg-background px-2 py-1 text-xs max-w-[140px]"
          >
            <option value="ALL">All Services</option>
            {servicesList.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>
        )}

        {environments.length > 0 && (
          <select
            aria-label="Filter by Environment"
            value={envFilter}
            onChange={(e) => onEnvFilterChange(e.target.value)}
            className="flex h-8 rounded-md border border-input bg-background px-2 py-1 text-xs"
          >
            <option value="ALL">All Envs</option>
            {environments.map((env) => (
              <option key={env} value={env}>
                {env}
              </option>
            ))}
          </select>
        )}

        {availableTags.length > 0 && (
          <select
            aria-label="Filter by Tag"
            value={tagFilter}
            onChange={(e) => onTagFilterChange(e.target.value)}
            className="flex h-8 rounded-md border border-input bg-background px-2 py-1 text-xs"
          >
            <option value="ALL">All Tags</option>
            {availableTags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        )}

        <div className="inline-flex rounded-md border p-0.5 bg-muted/40 ml-auto">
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
    </div>
  )
}
