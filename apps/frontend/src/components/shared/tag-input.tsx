import * as React from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface TagInputProps {
  value: string[]
  onChange: (tags: string[]) => void
  suggestionsUrl?: string
  placeholder?: string
  disabled?: boolean
}

function validateTag(tag: string, existing: string[]): 'empty' | 'too-long' | 'duplicate' | null {
  const trimmed = tag.trim()
  if (!trimmed) return 'empty'
  if (trimmed.length > 30) return 'too-long'
  if (existing.includes(trimmed)) return 'duplicate'
  return null
}

function TagInput({
  value,
  onChange,
  suggestionsUrl,
  placeholder = 'Type a tag and press Enter...',
  disabled = false,
}: TagInputProps) {
  const [inputValue, setInputValue] = React.useState('')
  const [isFocused, setIsFocused] = React.useState(false)
  const [allSuggestions, setAllSuggestions] = React.useState<string[]>([])
  const deferredQuery = React.useDeferredValue(inputValue)
  const inputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (!suggestionsUrl) return
    let cancelled = false
    fetch(suggestionsUrl)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => {
        if (cancelled) return
        if (Array.isArray(data)) {
          setAllSuggestions(data.filter((item): item is string => typeof item === 'string'))
        } else if (
          data &&
          typeof data === 'object' &&
          'tags' in data &&
          Array.isArray((data as { tags: unknown }).tags)
        ) {
          setAllSuggestions(
            (data as { tags: unknown[] }).tags.filter(
              (item): item is string => typeof item === 'string',
            ),
          )
        } else {
          setAllSuggestions([])
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [suggestionsUrl])

  const queryLower = deferredQuery.toLowerCase().trim()

  const filteredSuggestions = React.useMemo(() => {
    if (!queryLower) return []
    return allSuggestions.filter((s) => s.toLowerCase().includes(queryLower) && !value.includes(s))
  }, [allSuggestions, queryLower, value])

  const addTag = (raw: string) => {
    const tag = raw.trim()
    const error = validateTag(tag, value)
    if (error) return
    onChange([...value, tag])
    setInputValue('')
    inputRef.current?.focus()
  }

  const removeTag = (tag: string) => {
    onChange(value.filter((t) => t !== tag))
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      addTag(inputValue)
    }
    if (e.key === 'Backspace' && inputValue === '' && value.length > 0) {
      removeTag(value[value.length - 1])
    }
  }

  return (
    <div
      data-slot="tag-input"
      className={cn(
        'relative rounded-none border border-input bg-transparent transition-colors',
        'focus-within:border-ring focus-within:ring-1 focus-within:ring-ring/50',
        disabled && 'pointer-events-none cursor-not-allowed opacity-50',
      )}
    >
      <div
        className="flex min-h-8 flex-wrap items-center gap-1 px-2.5 py-1"
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((tag) => (
          <Badge key={tag} variant="secondary">
            {tag}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                removeTag(tag)
              }}
              className="ml-0.5 inline-flex cursor-pointer items-center justify-center leading-none hover:text-foreground/80"
              aria-label={`Remove ${tag}`}
            >
              ×
            </button>
          </Badge>
        ))}
        <input
          ref={inputRef}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setTimeout(() => setIsFocused(false), 200)}
          placeholder={value.length === 0 ? placeholder : ''}
          disabled={disabled}
          className="min-w-[60px] flex-1 border-none bg-transparent p-0 text-xs outline-none placeholder:text-muted-foreground"
        />
      </div>
      {isFocused && filteredSuggestions.length > 0 && (
        <ul className="absolute left-0 top-full z-10 mt-0.5 w-full border bg-popover shadow">
          {filteredSuggestions.map((s) => (
            <li
              key={s}
              onMouseDown={(e) => {
                e.preventDefault()
                addTag(s)
              }}
              className="cursor-pointer px-2.5 py-1.5 text-xs text-popover-foreground hover:bg-accent"
            >
              {s}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export { TagInput }
