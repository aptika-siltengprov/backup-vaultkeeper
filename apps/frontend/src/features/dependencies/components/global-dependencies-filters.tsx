import { useMemo } from 'react'
import { FilterPill } from '@/components/shared/filter-pill'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'
import {
  ECOSYSTEM_OPTIONS,
  type DependencyEcosystem,
  type GlobalDependenciesFilter,
  type GlobalDependencySeverityFilter,
} from '../types/dependency-types'

interface GlobalDependenciesFiltersProps {
  filter: GlobalDependenciesFilter
  projects: Array<{ id: number; name: string; key: string }>
  onChange: (next: GlobalDependenciesFilter) => void
}

const SEVERITY_FILTER_OPTIONS: Array<{ value: GlobalDependencySeverityFilter; label: string }> = [
  { value: 'any', label: 'Has vulnerabilities' },
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'unknown', label: 'Unknown' },
  { value: 'none', label: 'No vulnerabilities' },
]

export function GlobalDependenciesFilters({
  filter,
  projects,
  onChange,
}: GlobalDependenciesFiltersProps) {
  const projectOptions = useMemo(
    () => projects.map((p) => ({ value: String(p.id), label: `${p.name} (${p.key})` })),
    [projects],
  )

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchFilterPill
        value={filter.search ?? ''}
        onChange={(value) => onChange({ ...filter, search: value || undefined })}
        placeholder="Search targets or projects..."
      />

      <FilterPill
        mode="single"
        title="Ecosystem"
        value={filter.ecosystem ?? ''}
        onChange={(value) =>
          onChange({
            ...filter,
            ecosystem: (value || undefined) as DependencyEcosystem | undefined,
          })
        }
        options={ECOSYSTEM_OPTIONS}
        searchable={false}
      />

      <FilterPill
        mode="single"
        title="Project"
        value={filter.projectId ? String(filter.projectId) : ''}
        onChange={(value) =>
          onChange({
            ...filter,
            projectId: value ? Number(value) : undefined,
          })
        }
        options={projectOptions}
        searchPlaceholder="Filter projects..."
        emptyMessage="No matching projects."
      />

      <FilterPill
        mode="single"
        title="Vulnerabilities"
        value={filter.severity ?? ''}
        onChange={(value) =>
          onChange({
            ...filter,
            severity: (value || undefined) as GlobalDependencySeverityFilter | undefined,
          })
        }
        options={SEVERITY_FILTER_OPTIONS}
        searchable={false}
      />
    </div>
  )
}
