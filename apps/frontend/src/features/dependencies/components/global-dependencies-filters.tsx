import { Input } from '@/components/ui/input'
import type {
  DependencyEcosystem,
  GlobalDependenciesFilter,
  GlobalDependencySeverityFilter,
} from '../types/dependency-types'

interface GlobalDependenciesFiltersProps {
  filter: GlobalDependenciesFilter
  projects: Array<{ id: number; name: string; key: string }>
  onChange: (next: GlobalDependenciesFilter) => void
}

const selectClass =
  'h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export function GlobalDependenciesFilters({
  filter,
  projects,
  onChange,
}: GlobalDependenciesFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Input
        placeholder="Search targets or projects..."
        value={filter.search ?? ''}
        onChange={(e) => onChange({ ...filter, search: e.target.value || undefined })}
        className="w-full sm:w-64"
      />

      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span>Ecosystem</span>
        <select
          aria-label="Ecosystem"
          className={selectClass}
          value={filter.ecosystem ?? ''}
          onChange={(e) =>
            onChange({
              ...filter,
              ecosystem: (e.target.value || undefined) as DependencyEcosystem | undefined,
            })
          }
        >
          <option value="">All</option>
          <option value="node">Node</option>
          <option value="go">Go</option>
          <option value="php">PHP</option>
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span>Project</span>
        <select
          aria-label="Project"
          className={selectClass}
          value={filter.projectId ? String(filter.projectId) : ''}
          onChange={(e) =>
            onChange({
              ...filter,
              projectId: e.target.value ? Number(e.target.value) : undefined,
            })
          }
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={String(p.id)}>
              {p.name} ({p.key})
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span>Vulnerabilities</span>
        <select
          aria-label="Vulnerabilities"
          className={selectClass}
          value={filter.severity ?? ''}
          onChange={(e) =>
            onChange({
              ...filter,
              severity: (e.target.value || undefined) as GlobalDependencySeverityFilter | undefined,
            })
          }
        >
          <option value="">All</option>
          <option value="any">Has vulnerabilities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
          <option value="none">No vulnerabilities</option>
        </select>
      </label>
    </div>
  )
}
