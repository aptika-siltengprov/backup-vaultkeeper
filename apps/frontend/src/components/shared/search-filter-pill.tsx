import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { RiCloseLine, RiSearchLine } from '@remixicon/react'
import * as React from 'react'

export interface SearchFilterPillProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  title?: string
  maxTriggerChars?: number
  disabled?: boolean
  className?: string
}

function truncateText(text: string, maxChars = 24): string {
  if (text.length <= maxChars) return text
  return `${text.slice(0, maxChars)}…`
}

export function SearchFilterPill({
  value,
  onChange,
  placeholder = 'Search...',
  title = 'Search',
  maxTriggerChars = 24,
  disabled = false,
  className,
}: SearchFilterPillProps) {
  const [open, setOpen] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement>(null)

  // Focus input automatically when popover opens
  React.useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      }, 50)
      return () => clearTimeout(timer)
    }
  }, [open])

  const hasValue = !!value && value.trim().length > 0

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation()
    onChange('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      setOpen(false)
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          role="combobox"
          aria-label={title}
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'h-7.5 !border-dashed px-2.5 text-xs font-medium gap-1.5 transition-colors select-none',
            hasValue && '!border-solid border-primary/50 bg-primary/5 text-foreground',
            className,
          )}
        >
          <RiSearchLine className="size-3.5 text-muted-foreground shrink-0" />
          <span>{title}</span>

          {hasValue && (
            <>
              <span className="mx-0.5 h-3.5 w-px bg-border/80" />
              <span className="font-semibold text-primary truncate" title={value}>
                "{truncateText(value, maxTriggerChars)}"
              </span>

              {/* Clear button on pill */}
              <span
                role="button"
                tabIndex={0}
                onClick={handleClear}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    handleClear()
                  }
                }}
                className="ml-0.5 rounded p-0.5 hover:bg-muted text-muted-foreground hover:text-foreground"
                title="Clear search"
              >
                <RiCloseLine className="size-3" />
              </span>
            </>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-64 p-2 space-y-2" align="start">
        <div className="relative flex items-center">
          <RiSearchLine className="absolute left-2.5 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            ref={inputRef}
            type="text"
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            className="h-8 pl-8 pr-7 text-xs"
          />
          {hasValue && (
            <button
              type="button"
              onClick={() => {
                onChange('')
                inputRef.current?.focus()
              }}
              className="absolute right-2 text-muted-foreground hover:text-foreground p-0.5 rounded"
              title="Clear input"
            >
              <RiCloseLine className="size-3.5" />
            </button>
          )}
        </div>
        <div className="flex items-center justify-between text-[11px] text-muted-foreground px-0.5">
          <span>Press Enter to apply</span>
          {hasValue && (
            <button
              type="button"
              onClick={() => {
                onChange('')
                setOpen(false)
              }}
              className="text-xs hover:text-foreground hover:underline"
            >
              Clear
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
