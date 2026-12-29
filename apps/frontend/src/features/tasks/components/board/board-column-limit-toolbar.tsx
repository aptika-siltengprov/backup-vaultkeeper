import { Button } from '@/components/ui/button'
import { BOARD_COLUMN_LIMIT_OPTIONS, type BoardColumnLimit } from './board-utils'

interface BoardColumnLimitToolbarProps {
  columnLimit: BoardColumnLimit
  onChange: (next: BoardColumnLimit) => void
}

export function BoardColumnLimitToolbar({ columnLimit, onChange }: BoardColumnLimitToolbarProps) {
  return (
    <div className="flex items-center justify-end gap-2">
      <span className="text-xs text-muted-foreground">Per column</span>
      <div className="inline-flex rounded-md border p-1" role="group" aria-label="Per column">
        {BOARD_COLUMN_LIMIT_OPTIONS.map((option) => (
          <Button
            key={String(option)}
            type="button"
            variant={columnLimit === option ? 'secondary' : 'ghost'}
            size="xs"
            aria-pressed={columnLimit === option}
            onClick={() => onChange(option)}
          >
            {option === 'all' ? 'All' : option}
          </Button>
        ))}
      </div>
    </div>
  )
}
