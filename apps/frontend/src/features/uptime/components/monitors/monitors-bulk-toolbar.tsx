import { Button } from '@/components/ui/button'
import {
  RiDeleteBinLine,
  RiPauseCircleLine,
  RiPlayCircleLine,
  RiPriceTag3Line,
} from '@remixicon/react'

export interface MonitorsBulkToolbarProps {
  selectedCount: number
  onBulkPause: () => void
  onBulkResume: () => void
  onOpenBulkTag: () => void
  onOpenBulkDelete: () => void
  onClearSelection: () => void
}

export function MonitorsBulkToolbar({
  selectedCount,
  onBulkPause,
  onBulkResume,
  onOpenBulkTag,
  onOpenBulkDelete,
  onClearSelection,
}: MonitorsBulkToolbarProps) {
  if (selectedCount === 0) return null

  return (
    <div className="flex items-center justify-between p-2 rounded-md bg-muted/40 border text-xs">
      <span className="font-medium text-foreground">
        {selectedCount} {selectedCount === 1 ? 'monitor' : 'monitors'} selected
      </span>
      <div className="flex items-center gap-1.5">
        <Button variant="outline" size="sm" onClick={onBulkPause} className="h-7 text-xs gap-1">
          <RiPauseCircleLine className="size-3.5" />
          Bulk Pause
        </Button>
        <Button variant="outline" size="sm" onClick={onBulkResume} className="h-7 text-xs gap-1">
          <RiPlayCircleLine className="size-3.5" />
          Bulk Resume
        </Button>
        <Button variant="outline" size="sm" onClick={onOpenBulkTag} className="h-7 text-xs gap-1">
          <RiPriceTag3Line className="size-3.5" />
          Edit Tags
        </Button>
        <Button
          variant="destructive"
          size="sm"
          onClick={onOpenBulkDelete}
          className="h-7 text-xs gap-1"
        >
          <RiDeleteBinLine className="size-3.5" />
          Bulk Delete
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClearSelection}
          className="h-7 text-xs text-muted-foreground"
        >
          Clear
        </Button>
      </div>
    </div>
  )
}
