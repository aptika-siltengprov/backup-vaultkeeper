import * as React from 'react'
import { cn } from '@/lib/utils'

export function PageWrapper({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="page-wrapper" className={cn('space-y-6', className)} {...props} />
}
