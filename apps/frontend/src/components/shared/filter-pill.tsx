import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { RiAddLine, RiCheckLine, RiCloseLine } from '@remixicon/react'
import * as React from 'react'

export interface FilterPillOption {
  value: string
  label: string
  icon?: React.ComponentType<{ className?: string }>
  badge?: string | number
  description?: string
}

export type FilterPillSelectMode = 'single' | 'multiple'

export interface FilterPillSingleProps {
  mode: 'single'
  value?: string
  onChange?: (value: string) => void
  title: string
  options: FilterPillOption[]
  icon?: React.ComponentType<{ className?: string }>
  searchable?: boolean
  searchPlaceholder?: string
  emptyMessage?: string
  disabled?: boolean
  maxTriggerChars?: number
  className?: string
}

export interface FilterPillMultipleProps {
  mode?: 'multiple'
  value?: string[]
  onChange?: (value: string[]) => void
  title: string
  options: FilterPillOption[]
  icon?: React.ComponentType<{ className?: string }>
  searchable?: boolean
  searchPlaceholder?: string
  emptyMessage?: string
  disabled?: boolean
  maxTriggerChars?: number
  className?: string
}

export type FilterPillProps = FilterPillSingleProps | FilterPillMultipleProps

/** Helper to truncate text to maxChars (default 24 chars) with ellipsis */
function truncateLabel(text: string, maxChars = 24): string {
  if (text.length <= maxChars) return text
  return `${text.slice(0, maxChars)}…`
}

export function FilterPill(props: FilterPillProps) {
  const {
    title,
    options,
    icon: HeaderIcon,
    mode = 'multiple',
    value,
    searchable = true,
    searchPlaceholder = 'Filter...',
    emptyMessage = 'No matching options.',
    disabled = false,
    maxTriggerChars = 24,
    className,
  } = props
  const onChange = props.onChange as ((val: string | string[]) => void) | undefined
  const [open, setOpen] = React.useState(false)

  // Enforce all-or-nothing icon rule across options:
  // If one item has an icon, all items must have an icon. Otherwise, option icons are omitted.
  const someHaveIcon = options.some((opt) => !!opt.icon)
  const allHaveIcon = options.every((opt) => !!opt.icon)
  const shouldRenderIcons = someHaveIcon && allHaveIcon

  if (import.meta.env?.DEV && someHaveIcon && !allHaveIcon) {
    console.warn(
      `[FilterPill: "${title}"] Inconsistent option icons: if one item has an icon, all items must have an icon. Option icons disabled until all options provide one.`,
    )
  }

  // Normalize selected values as Set for easy lookup
  const selectedValues = React.useMemo(() => {
    if (value === undefined || value === null || value === '') return new Set<string>()
    if (Array.isArray(value)) return new Set(value.filter((v) => v !== ''))
    return new Set([value])
  }, [value])

  const selectedOptions = React.useMemo(() => {
    return options.filter((opt) => selectedValues.has(opt.value))
  }, [options, selectedValues])

  const handleSelect = (optionValue: string) => {
    if (mode === 'single') {
      const isSelected = selectedValues.has(optionValue)
      const next = isSelected ? '' : optionValue
      onChange?.(next)
      setOpen(false)
    } else {
      const nextSet = new Set(selectedValues)
      if (nextSet.has(optionValue)) {
        nextSet.delete(optionValue)
      } else {
        nextSet.add(optionValue)
      }
      onChange?.(Array.from(nextSet))
    }
  }

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation()
    if (mode === 'single') {
      onChange?.('')
    } else {
      onChange?.([])
    }
  }

  const hasSelections = selectedValues.size > 0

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
            hasSelections && '!border-solid border-primary/50 bg-primary/5 text-foreground',
            className,
          )}
        >
          {HeaderIcon ? (
            <HeaderIcon className="size-3.5 text-muted-foreground shrink-0" />
          ) : (
            <RiAddLine className="size-3.5 text-muted-foreground shrink-0" />
          )}

          <span>{title}</span>

          {hasSelections && (
            <>
              <span className="mx-0.5 h-3.5 w-px bg-border/80" />
              {/* Trigger display: text format (no badges), consistent across single and multi select */}
              {selectedValues.size === 1 ? (
                <div className="flex items-center gap-1 min-w-0">
                  {shouldRenderIcons &&
                    selectedOptions[0]?.icon &&
                    React.createElement(selectedOptions[0].icon, {
                      className: 'size-3.5 text-muted-foreground shrink-0',
                    })}
                  <span
                    className="font-semibold text-primary truncate"
                    title={selectedOptions[0]?.label}
                  >
                    {truncateLabel(selectedOptions[0]?.label ?? '', maxTriggerChars)}
                  </span>
                </div>
              ) : (
                <span className="font-semibold text-primary">{selectedValues.size} selected</span>
              )}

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
                title="Clear filter"
              >
                <RiCloseLine className="size-3" />
              </span>
            </>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-64 p-0" align="start">
        <Command>
          {searchable && (
            <CommandInput placeholder={searchPlaceholder} className="h-8 text-xs" autoFocus />
          )}
          <CommandList className="max-h-60 overflow-y-auto overflow-x-hidden">
            <CommandEmpty className="py-4 text-xs text-muted-foreground">
              {emptyMessage}
            </CommandEmpty>
            <CommandGroup>
              {options.map((option) => {
                const isSelected = selectedValues.has(option.value)
                const Icon = option.icon
                return (
                  <CommandItem
                    key={option.value}
                    value={option.label}
                    onSelect={() => handleSelect(option.value)}
                    className="flex w-full items-center justify-between gap-2 text-xs py-1.5 cursor-pointer [&>svg:last-child]:hidden"
                  >
                    {/* Left side: Optional Icon + Label/Description (does not truncate with arbitrary limit, wraps/truncates safely without horizontal scroll) */}
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {shouldRenderIcons && Icon && (
                        <Icon className="size-3.5 text-muted-foreground shrink-0" />
                      )}

                      <div className="flex flex-col min-w-0 flex-1">
                        <span
                          className={cn('truncate', isSelected && 'font-medium text-foreground')}
                          title={option.label}
                        >
                          {option.label}
                        </span>
                        {option.description && (
                          <span
                            className="text-xs text-muted-foreground truncate"
                            title={option.description}
                          >
                            {option.description}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right side: Optional Badge + Radio/Check indicator (justified to the most right) */}
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      {option.badge !== undefined && (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {option.badge}
                        </span>
                      )}

                      <div
                        className={cn(
                          'flex size-3.5 items-center justify-center border transition-colors shrink-0',
                          mode === 'single' ? 'rounded-full' : 'rounded-[3px]',
                          isSelected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-input opacity-70',
                        )}
                      >
                        {isSelected &&
                          (mode === 'single' ? (
                            <div className="size-1.5 rounded-full bg-primary-foreground" />
                          ) : (
                            <RiCheckLine className="size-3 stroke-[2.5]" />
                          ))}
                      </div>
                    </div>
                  </CommandItem>
                )
              })}
            </CommandGroup>

            {hasSelections && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    onSelect={() => handleClear()}
                    className="justify-center text-xs text-muted-foreground py-1.5 font-medium hover:text-foreground cursor-pointer [&>svg:last-child]:hidden"
                  >
                    Clear filters
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
