import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const statusBadgeVariants = cva(
  'inline-flex items-center justify-center rounded-full font-medium transition-colors whitespace-nowrap select-none border border-transparent',
  {
    variants: {
      status: {
        success: 'bg-success/15 text-success border-success/20',
        warning: 'bg-warning/15 text-warning border-warning/20',
        info: 'bg-info/15 text-info border-info/20',
        destructive: 'bg-destructive/15 text-destructive border-destructive/20',
        muted: 'bg-muted text-muted-foreground border-border',
      },
      size: {
        default: 'h-5 px-2 text-xs gap-1',
        sm: 'h-4 px-1.5 text-[10px] gap-0.5',
        lg: 'h-6 px-2.5 text-xs gap-1.5',
      },
    },
    defaultVariants: {
      status: 'muted',
      size: 'default',
    },
  },
)

export interface StatusBadgeProps
  extends React.ComponentProps<'span'>, VariantProps<typeof statusBadgeVariants> {}

export function StatusBadge({ status, size, className, ...props }: StatusBadgeProps) {
  return (
    <span
      data-slot="status-badge"
      className={cn(statusBadgeVariants({ status, size }), className)}
      {...props}
    />
  )
}
