import { Badge } from '@/components/ui/badge'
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
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import {
  RiAddLine,
  RiBookmark3Line,
  RiBookmarkFill,
  RiCheckLine,
  RiExpandUpDownLine,
  RiSparklingLine,
} from '@remixicon/react'
import * as React from 'react'

export interface PerspectiveViewItem<T = unknown> {
  id: string
  name: string
  icon?: React.ComponentType<{ className?: string }>
  badge?: string | number
  badgeVariant?: 'default' | 'destructive' | 'outline' | 'secondary'
  isFavorite?: boolean
  description?: string
  filter?: T
}

export type SavedPerspectiveSelectMode = 'single' | 'multiple'

export interface SavedPerspectivePillsSingleProps<T = unknown> {
  mode?: 'single'
  activeViewId: string
  onSelectView: (viewId: string) => void
  views: PerspectiveViewItem<T>[]
  searchable?: boolean
  searchPlaceholder?: string
  variant?: 'popover' | 'ribbon'
  onToggleFavorite?: (viewId: string) => void
  onSaveView?: (newViewName: string) => void
  showScopeDescriptor?: boolean
  className?: string
}

export interface SavedPerspectivePillsMultipleProps<T = unknown> {
  mode: 'multiple'
  activeViewId: string[]
  onSelectView: (viewIds: string[]) => void
  views: PerspectiveViewItem<T>[]
  searchable?: boolean
  searchPlaceholder?: string
  variant?: 'popover' | 'ribbon'
  onToggleFavorite?: (viewId: string) => void
  onSaveView?: (newViewName: string) => void
  showScopeDescriptor?: boolean
  className?: string
}

export type SavedPerspectivePillsProps<T = unknown> =
  SavedPerspectivePillsSingleProps<T> | SavedPerspectivePillsMultipleProps<T>

export function SavedPerspectivePills<T = unknown>(props: SavedPerspectivePillsProps<T>) {
  const {
    views,
    activeViewId,
    mode = 'single',
    searchable = true,
    searchPlaceholder = 'Search perspectives & views...',
    variant = 'popover',
    onToggleFavorite,
    onSaveView,
    showScopeDescriptor = true,
    className,
  } = props
  const onSelectView = props.onSelectView as (view: string | string[]) => void
  const [open, setOpen] = React.useState(false)
  const [savePopoverOpen, setSavePopoverOpen] = React.useState(false)
  const [newViewName, setNewViewName] = React.useState('')

  // Normalize selected IDs into a Set
  const selectedIds = React.useMemo(() => {
    if (!activeViewId) return new Set<string>()
    if (Array.isArray(activeViewId)) return new Set(activeViewId)
    return new Set([activeViewId])
  }, [activeViewId])

  const selectedViews = React.useMemo(() => {
    return views.filter((v) => selectedIds.has(v.id))
  }, [views, selectedIds])

  const handleSelect = (viewId: string) => {
    if (mode === 'single') {
      onSelectView(viewId)
      setOpen(false)
    } else {
      const next = new Set(selectedIds)
      if (next.has(viewId)) {
        // Don't allow empty selection if at 1 item, or allow clearing?
        next.delete(viewId)
      } else {
        next.add(viewId)
      }
      onSelectView(Array.from(next))
    }
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newViewName.trim()) return
    onSaveView?.(newViewName.trim())
    setNewViewName('')
    setSavePopoverOpen(false)
  }

  // Active descriptor
  const activeDescriptions = selectedViews.map((v) => v.description).filter(Boolean)

  if (variant === 'ribbon') {
    return (
      <div className={cn('space-y-2', className)}>
        {/* Horizontal scrollable pills ribbon */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {views.map((v) => {
            const Icon = v.icon
            const isSelected = selectedIds.has(v.id)
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => handleSelect(v.id)}
                className={cn(
                  'group flex shrink-0 items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-all select-none',
                  isSelected
                    ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                    : 'border-border/70 bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                <span>{v.name}</span>
                {v.badge !== undefined && (
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.2 text-[10px] font-mono leading-tight',
                      isSelected
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : v.badgeVariant === 'destructive'
                          ? 'bg-destructive/15 text-destructive'
                          : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {v.badge}
                  </span>
                )}
                {onToggleFavorite && (
                  <span
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggleFavorite(v.id)
                    }}
                    className={cn(
                      'ml-0.5 transition-opacity',
                      v.isFavorite
                        ? 'opacity-100 text-amber-400'
                        : 'opacity-0 group-hover:opacity-60 hover:!opacity-100',
                    )}
                    title={v.isFavorite ? 'Bookmarked view' : 'Bookmark view'}
                  >
                    {v.isFavorite ? (
                      <RiBookmarkFill className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <RiBookmark3Line className="h-3.5 w-3.5" />
                    )}
                  </span>
                )}
              </button>
            )
          })}

          {/* Add new custom view action */}
          {onSaveView && (
            <Popover open={savePopoverOpen} onOpenChange={setSavePopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7.5 shrink-0 text-xs border-dashed gap-1 text-muted-foreground hover:text-foreground"
                >
                  <RiAddLine className="h-3.5 w-3.5" /> Save View
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 p-2 space-y-2">
                <div className="text-xs font-semibold">Save Current View</div>
                <form onSubmit={handleSave} className="space-y-2">
                  <Input
                    value={newViewName}
                    onChange={(e) => setNewViewName(e.target.value)}
                    placeholder="View name e.g. Daily SFTP"
                    className="h-7 text-xs"
                    autoFocus
                  />
                  <Button type="submit" size="sm" className="w-full h-7 text-xs">
                    Save View
                  </Button>
                </form>
              </PopoverContent>
            </Popover>
          )}
        </div>

        {/* Scope descriptor */}
        {showScopeDescriptor && activeDescriptions.length > 0 && (
          <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground border border-border/40">
            <div className="flex items-center gap-2 truncate">
              <span className="font-medium text-foreground shrink-0">Current Scope:</span>
              <span className="truncate">{activeDescriptions.join(' • ')}</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] shrink-0 ml-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block animate-pulse" />
              <span>Live View</span>
            </div>
          </div>
        )}
      </div>
    )
  }

  // Default: Popover + Command combobox implementation
  const favorites = views.filter((v) => v.isFavorite)
  const regularViews = views.filter((v) => !v.isFavorite)

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              role="combobox"
              aria-expanded={open}
              className="h-8 border-dashed px-3 text-xs font-medium justify-between gap-2 max-w-sm"
            >
              <div className="flex items-center gap-1.5 truncate">
                <RiSparklingLine className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="font-normal text-muted-foreground">View:</span>

                {selectedViews.length === 0 ? (
                  <span className="text-muted-foreground">Select perspective...</span>
                ) : mode === 'single' ? (
                  <div className="flex items-center gap-1.5 truncate">
                    {selectedViews[0]?.icon &&
                      React.createElement(selectedViews[0].icon, {
                        className: 'h-3.5 w-3.5 text-muted-foreground shrink-0',
                      })}
                    <span className="font-medium text-foreground truncate">
                      {selectedViews[0]?.name}
                    </span>
                    {selectedViews[0]?.badge !== undefined && (
                      <Badge
                        variant={selectedViews[0].badgeVariant ?? 'secondary'}
                        className="rounded px-1.5 py-0 text-[10px] font-mono leading-tight"
                      >
                        {selectedViews[0].badge}
                      </Badge>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-1 truncate">
                    {selectedViews.length <= 2 ? (
                      selectedViews.map((v) => (
                        <Badge
                          key={v.id}
                          variant="secondary"
                          className="rounded px-1.5 py-0 text-[10px] font-normal gap-1"
                        >
                          {v.icon && <v.icon className="h-3 w-3 text-muted-foreground" />}
                          <span>{v.name}</span>
                        </Badge>
                      ))
                    ) : (
                      <Badge
                        variant="secondary"
                        className="rounded px-1.5 py-0 text-[10px] font-mono"
                      >
                        {selectedViews.length} views active
                      </Badge>
                    )}
                  </div>
                )}
              </div>
              <RiExpandUpDownLine className="h-3.5 w-3.5 shrink-0 opacity-50 ml-1" />
            </Button>
          </PopoverTrigger>

          <PopoverContent className="w-72 p-0" align="start">
            <Command>
              {searchable && (
                <CommandInput placeholder={searchPlaceholder} className="h-8 text-xs" autoFocus />
              )}
              <CommandList className="max-h-72">
                <CommandEmpty className="py-4 text-xs text-muted-foreground">
                  No perspectives found.
                </CommandEmpty>

                {/* Favorites Group */}
                {favorites.length > 0 && (
                  <CommandGroup heading="Bookmarked Perspectives">
                    {favorites.map((v) => renderCommandItem(v))}
                  </CommandGroup>
                )}

                {/* All Views Group */}
                {regularViews.length > 0 && (
                  <CommandGroup heading={favorites.length > 0 ? 'All Perspectives' : undefined}>
                    {regularViews.map((v) => renderCommandItem(v))}
                  </CommandGroup>
                )}

                {onSaveView && (
                  <>
                    <CommandSeparator />
                    <CommandGroup>
                      <CommandItem
                        onSelect={() => {
                          setOpen(false)
                          setSavePopoverOpen(true)
                        }}
                        className="text-xs py-1.5 cursor-pointer text-primary font-medium"
                      >
                        <RiAddLine className="h-3.5 w-3.5 mr-1" />
                        Save Current View...
                      </CommandItem>
                    </CommandGroup>
                  </>
                )}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        {/* Optional standalone save button when in popover view */}
        {onSaveView && (
          <Popover open={savePopoverOpen} onOpenChange={setSavePopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs border-dashed gap-1 text-muted-foreground hover:text-foreground"
              >
                <RiAddLine className="h-3.5 w-3.5" /> Save View
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-56 p-2.5 space-y-2">
              <div className="text-xs font-semibold">Save Current Perspective</div>
              <form onSubmit={handleSave} className="space-y-2">
                <Input
                  value={newViewName}
                  onChange={(e) => setNewViewName(e.target.value)}
                  placeholder="View name e.g. Daily SFTP"
                  className="h-7 text-xs"
                  autoFocus
                />
                <Button type="submit" size="sm" className="w-full h-7 text-xs">
                  Save View
                </Button>
              </form>
            </PopoverContent>
          </Popover>
        )}
      </div>

      {/* Scope descriptor */}
      {showScopeDescriptor && activeDescriptions.length > 0 && (
        <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground border border-border/40">
          <div className="flex items-center gap-2 truncate">
            <span className="font-medium text-foreground shrink-0">Current Scope:</span>
            <span className="truncate">{activeDescriptions.join(' • ')}</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[11px] shrink-0 ml-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block animate-pulse" />
            <span>Live View</span>
          </div>
        </div>
      )}
    </div>
  )

  function renderCommandItem(v: PerspectiveViewItem<T>) {
    const isSelected = selectedIds.has(v.id)
    const Icon = v.icon
    return (
      <CommandItem
        key={v.id}
        value={v.name}
        onSelect={() => handleSelect(v.id)}
        className="flex items-center gap-2 text-xs py-1.5 cursor-pointer"
      >
        {/* Selection check/radio mark */}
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

        {/* Optional icon */}
        {Icon && <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}

        {/* Label & Description */}
        <div className="flex flex-col flex-1 min-w-0">
          <span className={cn('truncate', isSelected && 'font-medium text-foreground')}>
            {v.name}
          </span>
          {v.description && (
            <span className="text-[10px] text-muted-foreground truncate">{v.description}</span>
          )}
        </div>

        {/* Badge */}
        {v.badge !== undefined && (
          <span className="ml-auto font-mono text-[10px] text-muted-foreground shrink-0">
            {v.badge}
          </span>
        )}

        {/* Favorite toggle */}
        {onToggleFavorite && (
          <span
            onClick={(e) => {
              e.stopPropagation()
              onToggleFavorite(v.id)
            }}
            className={cn(
              'ml-1 p-0.5 rounded hover:bg-muted/80 text-muted-foreground transition-opacity',
              v.isFavorite ? 'text-amber-400 opacity-100' : 'opacity-40 hover:opacity-100',
            )}
            title={v.isFavorite ? 'Bookmarked' : 'Bookmark'}
          >
            {v.isFavorite ? (
              <RiBookmarkFill className="h-3 w-3 fill-current" />
            ) : (
              <RiBookmark3Line className="h-3 w-3" />
            )}
          </span>
        )}
      </CommandItem>
    )
  }
}
