import { RiAddLine, RiLayoutGridLine, RiSearchLine, RiTableLine } from '@remixicon/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
  onNewProject: () => void
}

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
  onNewProject,
}: ProjectHubToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-60">
        <div className="relative flex-1 max-w-xs">
          <RiSearchLine className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search projects..."
            aria-label="Search projects"
            className="pl-9"
          />
        </div>
        <Select value={selectedTag} onValueChange={onSelectedTagChange}>
          <SelectTrigger className="w-40" aria-label="Filter by tag">
            <SelectValue placeholder="All tags" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All tags</SelectItem>
            {availableTags.map((tag) => (
              <SelectItem key={tag} value={tag}>
                {tag}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sortBy} onValueChange={(v) => onSortByChange(v as ProjectHubSortOption)}>
          <SelectTrigger className="w-44" aria-label="Sort projects">
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">Pinned first</SelectItem>
            <SelectItem value="name">Name (A–Z)</SelectItem>
            <SelectItem value="updated">Recently updated</SelectItem>
            <SelectItem value="health">Health (worst first)</SelectItem>
          </SelectContent>
        </Select>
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
        <Button type="button" onClick={onNewProject}>
          <RiAddLine className="size-4 mr-1" />
          New project
        </Button>
      </div>
    </div>
  )
}
