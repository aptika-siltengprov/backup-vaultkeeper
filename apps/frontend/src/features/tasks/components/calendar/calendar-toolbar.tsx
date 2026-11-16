import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { RiArrowLeftSLine, RiArrowRightSLine } from '@remixicon/react'
import type { CalendarViewMode } from '../../lib/calendar-grid'
import type { Project } from '../../types'

interface CalendarToolbarProps {
  label: string
  viewMode: CalendarViewMode
  projectId: number | undefined
  includeDone: boolean
  projects: Project[]
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  onViewModeChange: (mode: CalendarViewMode) => void
  onProjectChange: (projectId: number | undefined) => void
  onIncludeDoneChange: (includeDone: boolean) => void
}

export function CalendarToolbar({
  label,
  viewMode,
  projectId,
  includeDone,
  projects,
  onPrev,
  onNext,
  onToday,
  onViewModeChange,
  onProjectChange,
  onIncludeDoneChange,
}: CalendarToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Previous"
            onClick={onPrev}
          >
            <RiArrowLeftSLine />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onToday}>
            Today
          </Button>
          <Button type="button" variant="outline" size="icon-sm" aria-label="Next" onClick={onNext}>
            <RiArrowRightSLine />
          </Button>
        </div>
        <h2 className="ml-2 text-lg font-semibold tracking-tight">{label}</h2>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Select
          value={projectId !== undefined ? String(projectId) : 'all'}
          onValueChange={(val) => onProjectChange(val === 'all' ? undefined : Number(val))}
        >
          <SelectTrigger className="h-8 w-[180px]" aria-label="Filter by project">
            <SelectValue placeholder="All projects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All projects</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={String(p.id)}>
                {p.emoji} {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          <Checkbox
            id="calendar-show-completed"
            checked={includeDone}
            onCheckedChange={(checked) => onIncludeDoneChange(checked === true)}
          />
          <Label htmlFor="calendar-show-completed" className="cursor-pointer text-sm">
            Show completed
          </Label>
        </div>

        <div
          className="inline-flex rounded-md border bg-muted/40 p-0.5"
          role="group"
          aria-label="Calendar view"
        >
          <Button
            type="button"
            variant={viewMode === 'month' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={() => onViewModeChange('month')}
          >
            Month
          </Button>
          <Button
            type="button"
            variant={viewMode === 'week' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={() => onViewModeChange('week')}
          >
            Week
          </Button>
        </div>
      </div>
    </div>
  )
}
