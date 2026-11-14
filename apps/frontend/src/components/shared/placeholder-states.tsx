import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { RiInbox2Line } from '@remixicon/react'

interface TableSkeletonProps {
  className?: string
  rowCount?: number
  columnWidths?: string[]
}

export function TableSkeleton({
  className,
  rowCount = 5,
  columnWidths = ['w-24', 'w-32'],
}: TableSkeletonProps) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="rounded-xl border overflow-hidden">
        <div className="border-b p-4">
          <div className="flex gap-4">
            {columnWidths.map((width, idx) => (
              <Skeleton key={idx} className={cn('h-4', width)} />
            ))}
          </div>
        </div>
        {Array.from({ length: rowCount }).map((_, i) => (
          <div key={i} className="border-b p-4 last:border-b-0">
            <div className="flex gap-4">
              {columnWidths.map((width, idx) => (
                <Skeleton key={idx} className={cn('h-4', width)} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

interface EmptyStateProps {
  message?: string
  className?: string
}

export function EmptyState({ message = 'No items found', className }: EmptyStateProps) {
  return (
    <Empty className={className}>
      <EmptyHeader>
        <div className="flex justify-center text-muted-foreground mb-1">
          <RiInbox2Line className="size-6" />
        </div>
        <EmptyTitle>{message}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  )
}

interface ErrorStateProps {
  message?: string
  className?: string
}

export function ErrorState({
  message = 'Failed to load data. Please try again.',
  className,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center border border-dashed py-12',
        className,
      )}
    >
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  )
}
