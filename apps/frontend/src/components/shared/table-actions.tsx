import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useTableActionMode, type TableActionMode } from '@/components/ui/table'
import { RiMoreFill } from '@remixicon/react'
import * as React from 'react'

export type { TableActionMode }
export type TableActionVariant = 'default' | 'danger'

export interface TableAction<T> {
  key: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  onClick: (row: T, event: React.MouseEvent) => void
  variant?: TableActionVariant | 'destructive'
  disabled?: boolean | ((row: T) => boolean)
  hidden?: boolean | ((row: T) => boolean)
}

export interface TableActionsProps<T> {
  actions: TableAction<T>[]
  mode?: TableActionMode
  row: T
  maxVisible?: number
  className?: string
  /** Accessible label for the overflow button (defaults to "More actions") */
  moreLabel?: string
}

/**
 * Reusable table row actions component supporting two display modes:
 * - "normal": Actions sit in their own column, always visible as a horizontal row of ghost icon buttons.
 * - "fixed": Gmail-style hover actions that overlay the right edge of the row with a smooth gradient fade.
 *
 * Gradient wiring:
 * In "fixed" mode, the actions container uses a horizontal gradient ending with var(--row-bg).
 * TableRow sets --row-bg on the <tr> for default, hover, selected, and active dropdown states.
 * This guarantees an exact color match across light and dark modes with zero layout shift.
 */
export function TableActions<T>({
  actions,
  mode: modeProp,
  row,
  maxVisible = 3,
  className,
  moreLabel = 'More actions',
}: TableActionsProps<T>) {
  const contextMode = useTableActionMode()
  const mode = modeProp ?? contextMode
  const [dropdownOpen, setDropdownOpen] = React.useState(false)

  // Filter out hidden actions (supports boolean or predicate function)
  const nonHiddenActions = React.useMemo(() => {
    return actions.filter((action) => {
      if (typeof action.hidden === 'function') {
        return !action.hidden(row)
      }
      return !action.hidden
    })
  }, [actions, row])

  // Partition into visible direct buttons and overflow dropdown items
  const { visibleActions, overflowActions } = React.useMemo(() => {
    const visible = nonHiddenActions.slice(0, maxVisible)
    const overflow = nonHiddenActions.slice(maxVisible)
    return { visibleActions: visible, overflowActions: overflow }
  }, [nonHiddenActions, maxVisible])

  if (visibleActions.length === 0 && overflowActions.length === 0) {
    return null
  }

  const isSticky = mode === 'sticky'

  // Sticky mode styling:
  // - Absolute positioning overlaying the right edge of the sticky table cell
  // - Left padding (pl-10 = 40px) to provide runway for the fade gradient
  // - Smooth 200ms opacity transition + slight 4px horizontal slide-in
  // - Kept visible when dropdown is open, row is hovered, or focus is within
  const stickyClasses = cn(
    'absolute right-0 inset-y-0 z-20 flex items-center justify-end pl-10 pr-2',
    'transition-[opacity,transform] duration-200 ease-in-out',
    dropdownOpen
      ? 'opacity-100 pointer-events-auto translate-x-0'
      : 'opacity-0 pointer-events-none translate-x-1 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-x-0',
    'table-actions-sticky',
  )

  const normalClasses = 'relative inline-flex items-center justify-end gap-1'

  // Soft horizontal gradient from transparent (left) to the row background color (right).
  // var(--row-bg) is set dynamically on <tr> to match normal, hover, selected, and striped states.
  const gradientStyle: React.CSSProperties = isSticky
    ? {
        background:
          'linear-gradient(to right, transparent 0%, var(--row-bg) 40%, var(--row-bg) 100%)',
      }
    : {}

  return (
    <TooltipProvider delayDuration={150}>
      <div
        data-slot="table-actions"
        data-mode={mode}
        data-dropdown-open={dropdownOpen ? 'true' : undefined}
        className={cn(isSticky ? stickyClasses : normalClasses, className)}
        style={gradientStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1">
          {visibleActions.map((action) => {
            const isDisabled =
              typeof action.disabled === 'function'
                ? action.disabled(row)
                : Boolean(action.disabled)
            const isDanger = action.variant === 'danger' || action.variant === 'destructive'
            const Icon = action.icon

            const buttonStyle = isDanger
              ? 'text-muted-foreground hover:text-destructive hover:bg-destructive/10 dark:hover:bg-destructive/20 focus-visible:text-destructive focus-visible:ring-destructive/30'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring'

            return (
              <Tooltip key={action.key}>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={action.label}
                    title={action.label}
                    disabled={isDisabled}
                    className={cn(
                      'size-8 rounded-none shrink-0 p-0 transition-colors',
                      buttonStyle,
                    )}
                    onClick={(e) => {
                      e.stopPropagation()
                      if (!isDisabled) {
                        action.onClick(row, e)
                      }
                    }}
                  >
                    <Icon className="size-4" />
                    <span className="sr-only">{action.label}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">{action.label}</TooltipContent>
              </Tooltip>
            )
          })}

          {overflowActions.length > 0 && (
            <DropdownMenu open={dropdownOpen} onOpenChange={setDropdownOpen}>
              <Tooltip open={dropdownOpen ? false : undefined}>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={moreLabel}
                      className="size-8 rounded-none shrink-0 p-0 text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring transition-colors"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <RiMoreFill className="size-4" />
                      <span className="sr-only">{moreLabel}</span>
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="top">{moreLabel}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent
                align="end"
                className="w-44"
                onClick={(e) => e.stopPropagation()}
              >
                {overflowActions.map((action) => {
                  const isDisabled =
                    typeof action.disabled === 'function'
                      ? action.disabled(row)
                      : Boolean(action.disabled)
                  const isDanger = action.variant === 'danger' || action.variant === 'destructive'
                  const Icon = action.icon

                  return (
                    <DropdownMenuItem
                      key={action.key}
                      disabled={isDisabled}
                      variant={isDanger ? 'destructive' : 'default'}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (!isDisabled) {
                          action.onClick(row, e)
                        }
                      }}
                    >
                      <Icon className="size-4" />
                      <span>{action.label}</span>
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </TooltipProvider>
  )
}
