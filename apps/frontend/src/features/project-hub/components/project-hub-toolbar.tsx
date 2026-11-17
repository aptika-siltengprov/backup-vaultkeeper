import { RiLayoutGridLine, RiPriceTag3Line, RiSortDesc, RiTableLine } from '@remixicon/react'
import { FilterPill, type FilterPillOption } from '@/components/shared/filter-pill'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'
import { Button } from '@/components/ui/button'
import type { ProjectHubDisplayStyle, ProjectHubSortOption } from '../types/project-hub'

interface ProjectHubToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  selectedTag: string
  onSelectedTagChange: (value: string) => void
  availableTags: string[]
  sortBy: ProjectHubSortOption
  onSortByChange: (value: ProjectHubSortOption) => void
  displayStyle: ProjectHubDisplayStyle
  onDisplayStyleChange: (style: ProjectHubDisplayStyle) => void
}

const SORT_OPTIONS: FilterPillOption[] = [
  { value: 'default', label: 'Pinned first' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'health', label: 'Health (worst first)' },
]

export function ProjectHubToolbar({
  search,
  onSearchChange,
  selectedTag,
  onSelectedTagChange,
  availableTags,
  sortBy,
  onSortByChange,
  displayStyle,
  onDisplayStyleChange,
}: ProjectHubToolbarProps) {
  const tagOptions: FilterPillOption[] = availableTags.map((tag) => ({
    value: tag,
    label: tag,
  }))

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-60">
        <SearchFilterPill
          value={search}
          onChange={onSearchChange}
          placeholder="Search projects..."
          title="Search"
        />
        <FilterPill
          mode="single"
          title="Tag"
          icon={RiPriceTag3Line}
          options={tagOptions}
          value={selectedTag === 'all' ? '' : selectedTag}
          onChange={(val) => onSelectedTagChange(val || 'all')}
          searchPlaceholder="Filter tags..."
          emptyMessage="No tags found."
        />
        <FilterPill
          mode="single"
          title="Sort"
          icon={RiSortDesc}
          options={SORT_OPTIONS}
          value={sortBy}
          onChange={(val) => onSortByChange((val || 'default') as ProjectHubSortOption)}
          searchable={false}
        />
      </div>
      <div className="flex items-center gap-2">
        <div
          className="inline-flex rounded-md border p-0.5"
          role="group"
          aria-label="Display style"
        >
          <Button
            type="button"
            variant={displayStyle === 'card' ? 'secondary' : 'ghost'}
            size="sm"
            aria-label="Card view"
            aria-pressed={displayStyle === 'card'}
            onClick={() => onDisplayStyleChange('card')}
          >
            <RiLayoutGridLine className="size-4" />
          </Button>
          <Button
            type="button"
            variant={displayStyle === 'table' ? 'secondary' : 'ghost'}
            size="sm"
            aria-label="Table view"
            aria-pressed={displayStyle === 'table'}
            onClick={() => onDisplayStyleChange('table')}
          >
            <RiTableLine className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
