import { FilterPill } from '@/components/shared/filter-pill'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'
import type { DependencySnapshotFilters } from '../lib/dependency-metrics'

const UPDATE_OPTIONS = [
  { value: 'outdated', label: 'Outdated only' },
  { value: 'major', label: 'Major' },
  { value: 'minor', label: 'Minor' },
  { value: 'patch', label: 'Patch' },
  { value: 'none', label: 'Up to date' },
]

const SCOPE_OPTIONS = [
  { value: 'runtime', label: 'Runtime' },
  { value: 'dev', label: 'Dev' },
]

const SEVERITY_OPTIONS = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'unknown', label: 'Unknown' },
]

interface DependencyFiltersBarProps {
  filters: DependencySnapshotFilters
  onChange: (filters: DependencySnapshotFilters) => void
}

export function DependencyFiltersBar({ filters, onChange }: DependencyFiltersBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchFilterPill
        value={filters.search}
        onChange={(search) => onChange({ ...filters, search })}
        placeholder="Search packages or advisories..."
      />
      <FilterPill
        mode="single"
        title="Update"
        value={filters.update}
        onChange={(update) => onChange({ ...filters, update })}
        options={UPDATE_OPTIONS}
        searchable={false}
      />
      <FilterPill
        mode="single"
        title="Scope"
        value={filters.scope}
        onChange={(scope) => onChange({ ...filters, scope })}
        options={SCOPE_OPTIONS}
        searchable={false}
      />
      <FilterPill
        title="Severity"
        value={filters.severity}
        onChange={(severity) => onChange({ ...filters, severity })}
        options={SEVERITY_OPTIONS}
        searchable={false}
      />
    </div>
  )
}
