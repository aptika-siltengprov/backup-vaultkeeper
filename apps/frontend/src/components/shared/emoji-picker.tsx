import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import * as React from 'react'

const CURATED_EMOJIS = [
  '📦',
  '🚀',
  '🛠️',
  '🐛',
  '✨',
  '📱',
  '💻',
  '🌐',
  '🔒',
  '📊',
  '📝',
  '🎯',
  '⚡',
  '🔥',
  '🧪',
  '🎨',
  '📚',
  '🏠',
  '⚙️',
  '🗂️',
]

const EMOJI_PATTERN = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3/u

function isValidEmoji(value: string): boolean {
  const trimmed = value.trim()
  return Boolean(trimmed) && EMOJI_PATTERN.test(trimmed)
}

interface EmojiPickerProps {
  value: string
  onChange: (emoji: string) => void
  disabled?: boolean
  className?: string
  ariaLabel?: string
}

export function EmojiPicker({
  value,
  onChange,
  disabled = false,
  className,
  ariaLabel = 'Choose project emoji',
}: EmojiPickerProps) {
  const [open, setOpen] = React.useState(false)
  const [customInput, setCustomInput] = React.useState('')

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled) return
    setCustomInput('')
    setOpen(nextOpen)
  }

  const handleSelect = (emoji: string) => {
    onChange(emoji)
    setCustomInput('')
    setOpen(false)
  }

  const commitCustomInput = () => {
    if (!isValidEmoji(customInput)) return
    onChange(customInput.trim())
    setCustomInput('')
    setOpen(false)
  }

  return (
    <Popover open={disabled ? false : open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={disabled}
          aria-label={ariaLabel}
          className={cn('h-9 w-9 text-lg shrink-0', className)}
        >
          <span>{value || '📦'}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 space-y-3">
        <div className="grid grid-cols-5 gap-1">
          {CURATED_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleSelect(emoji)}
              className={cn(
                'flex h-9 w-full items-center justify-center text-lg hover:bg-accent transition-colors',
                value === emoji && 'bg-accent ring-1 ring-ring',
              )}
              aria-label={`Select emoji ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <Input
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commitCustomInput()
              }
            }}
            placeholder="Or type/paste emoji..."
            aria-label="Custom emoji"
            maxLength={32}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={commitCustomInput}
            disabled={!isValidEmoji(customInput)}
          >
            Apply
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
