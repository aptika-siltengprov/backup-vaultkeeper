import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import * as React from 'react'

interface SectionCardProps {
  id?: string
  title: string
  description?: string
  badge?: string
  className?: string
  children: React.ReactNode
}

export function SectionCard({
  id,
  title,
  description,
  badge,
  className,
  children,
}: SectionCardProps) {
  return (
    <section id={id} className={cn('scroll-mt-20 border bg-card text-card-foreground', className)}>
      <div className="border-b px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="font-heading text-sm font-semibold tracking-tight">{title}</h3>
            {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
          </div>
          {badge ? (
            <Badge variant="secondary" className="font-mono text-[10px]">
              {badge}
            </Badge>
          ) : null}
        </div>
      </div>
      <div className="p-4 sm:p-6">{children}</div>
    </section>
  )
}

interface ComponentShowcaseProps {
  title: string
  description?: string
  tags?: string[]
  children: React.ReactNode
  className?: string
}

export function ComponentShowcase({
  title,
  description,
  tags,
  children,
  className,
}: ComponentShowcaseProps) {
  return (
    <div
      className={cn(
        'space-y-3 rounded-none border border-border/80 bg-background/50 p-4',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-foreground">{title}</h4>
          {description ? <p className="text-[11px] text-muted-foreground">{description}</p> : null}
        </div>
        {tags && tags.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <div className="pt-1">{children}</div>
    </div>
  )
}
