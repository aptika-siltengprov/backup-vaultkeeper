import * as React from 'react'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { TagInput } from '@/components/shared/tag-input'
import { RiLoader2Line } from '@remixicon/react'

interface BulkTagModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedCount: number
  onApply: (tags: string[]) => Promise<void>
}

export function BulkTagModal({ open, onOpenChange, selectedCount, onApply }: BulkTagModalProps) {
  const [tags, setTags] = React.useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const handleApply = async () => {
    setIsSubmitting(true)
    try {
      await onApply(tags)
      onOpenChange(false)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Tags ({selectedCount} monitors selected)</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2 text-xs">
          <Label>Set tags for selected monitors</Label>
          <TagInput
            value={tags}
            onChange={setTags}
            placeholder="Type a tag and press Enter..."
            suggestionsUrl="/api/uptime/tags"
          />
          <p className="text-muted-foreground text-[11px]">
            This will overwrite the tags of all {selectedCount} selected monitors.
          </p>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" size="sm" disabled={isSubmitting}>
              Cancel
            </Button>
          </DialogClose>
          <Button size="sm" onClick={handleApply} disabled={isSubmitting}>
            {isSubmitting && <RiLoader2Line className="animate-spin size-3.5 mr-1" />}
            Apply Tags
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
