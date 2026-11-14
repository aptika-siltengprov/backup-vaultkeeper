import * as React from 'react'
import { TableRow as UiTableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'

export function DataRow({ className, ...props }: React.ComponentProps<typeof UiTableRow>) {
  return <UiTableRow className={cn('group relative bg-[var(--row-bg)]', className)} {...props} />
}
