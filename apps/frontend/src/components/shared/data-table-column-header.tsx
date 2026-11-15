import type { Column } from '@tanstack/react-table'
import { RiArrowDownSFill, RiArrowUpSFill, RiExpandUpDownFill } from '@remixicon/react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

interface DataTableColumnHeaderProps<TData, TValue> extends React.HTMLAttributes<HTMLDivElement> {
  column: Column<TData, TValue>
  title: string
}

export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <div className={cn(className)}>{title}</div>
  }

  return (
    <div className={cn('flex items-center space-x-1', className)}>
      <span>{title}</span>
      <Button
        variant="ghost"
        size="icon-xs"
        className="h-6 w-6 text-muted-foreground hover:text-foreground"
        onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        aria-label={`Sort by ${title}`}
      >
        {column.getIsSorted() === 'desc' ? (
          <RiArrowDownSFill className="h-3.5 w-3.5" />
        ) : column.getIsSorted() === 'asc' ? (
          <RiArrowUpSFill className="h-3.5 w-3.5" />
        ) : (
          <RiExpandUpDownFill className="h-3.5 w-3.5" />
        )}
      </Button>
    </div>
  )
}
