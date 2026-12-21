import { FilterPill } from '@/components/shared/filter-pill'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'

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
  search: string
  onSearchChange: (value: string) => void
  updateFilter: string
  onUpdateFilterChange: (value: string) => void
  scopeFilter: string
  onScopeFilterChange: (value: string) => void
  severityFilter: string[]
  onSeverityFilterChange: (value: string[]) => void
}

export function DependencyFiltersBar({
  search,
  onSearchChange,
  updateFilter,
  onUpdateFilterChange,
  scopeFilter,
  onScopeFilterChange,
  severityFilter,
  onSeverityFilterChange,
}: DependencyFiltersBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchFilterPill
        value={search}
        onChange={onSearchChange}
        placeholder="Search packages or advisories..."
      />
      <FilterPill
        mode="single"
        title="Update"
        value={updateFilter}
        onChange={onUpdateFilterChange}
        options={UPDATE_OPTIONS}
        searchable={false}
      />
      <FilterPill
        mode="single"
        title="Scope"
        value={scopeFilter}
        onChange={onScopeFilterChange}
        options={SCOPE_OPTIONS}
        searchable={false}
      />
      <FilterPill
        title="Severity"
        value={severityFilter}
        onChange={onSeverityFilterChange}
        options={SEVERITY_OPTIONS}
        searchable={false}
      />
    </div>
  )
}
