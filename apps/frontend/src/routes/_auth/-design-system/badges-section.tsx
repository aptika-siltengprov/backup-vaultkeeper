import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/shared/status-badge'
import { TaskPriorityIndicator } from '@/components/shared/task-priority-indicator'
import { TriggerBadge } from '@/components/shared/trigger-badge'
import { ComponentShowcase, SectionCard } from './section-card'
import {
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiErrorWarningLine,
  RiInformationLine,
  RiTimeLine,
} from '@remixicon/react'

const BADGE_VARIANTS = [
  { variant: 'default' as const, label: 'Default' },
  { variant: 'secondary' as const, label: 'Secondary' },
  { variant: 'destructive' as const, label: 'Destructive' },
  { variant: 'outline' as const, label: 'Outline' },
  { variant: 'ghost' as const, label: 'Ghost' },
  { variant: 'link' as const, label: 'Link' },
]

const STATUS_VARIANTS = [
  { status: 'success' as const, label: 'Success' },
  { status: 'warning' as const, label: 'Warning' },
  { status: 'info' as const, label: 'Info' },
  { status: 'destructive' as const, label: 'Destructive' },
  { status: 'muted' as const, label: 'Muted' },
]

export function BadgesSection() {
  return (
    <SectionCard
      id="section-badges"
      title="Badges & Indicators"
      description="Status indicators, tags, priority icons, and trigger type chips"
      badge="Primitive & Domain"
    >
      <div className="space-y-8">
        <ComponentShowcase
          title="Badge Variants (Stock Nova)"
          description="Stock button/tag badges with link/ghost/outline options"
          tags={['default', 'secondary', 'destructive', 'outline', 'ghost', 'link']}
        >
          <div className="flex flex-wrap items-center gap-2">
            {BADGE_VARIANTS.map(({ variant, label }) => (
              <Badge key={variant} variant={variant}>
                {label}
              </Badge>
            ))}
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="StatusBadge (Semantic Tinted Pills)"
          description="Domain status indicators using semantic CSS tokens"
          tags={['success', 'warning', 'info', 'destructive', 'muted']}
        >
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_VARIANTS.map(({ status, label }) => (
              <StatusBadge key={status} status={status}>
                {label}
              </StatusBadge>
            ))}
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="StatusBadge Sizing Scale"
          description="Compact height tiers: sm (h-4), default (h-5), and lg (h-6)"
          tags={['sm', 'default', 'lg']}
        >
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge size="sm" status="info">
              Small (sm, 16px)
            </StatusBadge>
            <StatusBadge size="default" status="info">
              Default (20px)
            </StatusBadge>
            <StatusBadge size="lg" status="info">
              Large (lg, 24px)
            </StatusBadge>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="StatusBadges with Icons"
          description="Combining StatusBadge with RemixIcon glyphs for high-recognition status signals"
          tags={['Icons', 'Status']}
        >
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="success">
              <RiCheckboxCircleLine className="size-3" />
              Verified Target
            </StatusBadge>
            <StatusBadge status="warning">
              <RiErrorWarningLine className="size-3" />
              Expiring Key
            </StatusBadge>
            <StatusBadge status="destructive">
              <RiCloseCircleLine className="size-3" />
              Connection Failed
            </StatusBadge>
            <StatusBadge status="info">
              <RiInformationLine className="size-3" />
              Cron Active
            </StatusBadge>
            <Badge variant="outline">
              <RiTimeLine className="size-3" />
              2h Ago
            </Badge>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Domain Component: TriggerBadge"
          description="Component mapping backup trigger origin ('manual' | 'scheduled' | 'self')"
          tags={['Domain Component', 'TriggerBadge']}
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border bg-card p-2">
              <span className="font-mono text-xs text-muted-foreground">triggeredBy="manual":</span>
              <TriggerBadge triggeredBy="manual" />
            </div>
            <div className="flex items-center gap-2 rounded-lg border bg-card p-2">
              <span className="font-mono text-xs text-muted-foreground">
                triggeredBy="scheduled":
              </span>
              <TriggerBadge triggeredBy="scheduled" />
            </div>
            <div className="flex items-center gap-2 rounded-lg border bg-card p-2">
              <span className="font-mono text-xs text-muted-foreground">triggeredBy="self":</span>
              <TriggerBadge triggeredBy="self" />
            </div>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Domain Component: TaskPriorityIndicator"
          description="Task priority glyphs and labels for 'high', 'medium', 'low', and 'none'"
          tags={['Domain Component', 'TaskPriorityIndicator']}
        >
          <div className="space-y-3">
            <div>
              <p className="text-xs font-semibold mb-2">With Label (showLabel=true):</p>
              <div className="flex flex-wrap items-center gap-4">
                <div className="rounded-lg border bg-card p-2">
                  <TaskPriorityIndicator priority="high" showLabel />
                </div>
                <div className="rounded-lg border bg-card p-2">
                  <TaskPriorityIndicator priority="medium" showLabel />
                </div>
                <div className="rounded-lg border bg-card p-2">
                  <TaskPriorityIndicator priority="low" showLabel />
                </div>
                <div className="rounded-lg border bg-card p-2">
                  <TaskPriorityIndicator priority="none" showLabel />
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold mb-2">
                Icon Only (showLabel=false, for tight table cells):
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <div className="rounded-lg border bg-card p-2 flex items-center gap-2">
                  <TaskPriorityIndicator priority="high" />
                  <span className="font-mono text-[10px] text-muted-foreground">High</span>
                </div>
                <div className="rounded-lg border bg-card p-2 flex items-center gap-2">
                  <TaskPriorityIndicator priority="medium" />
                  <span className="font-mono text-[10px] text-muted-foreground">Medium</span>
                </div>
                <div className="rounded-lg border bg-card p-2 flex items-center gap-2">
                  <TaskPriorityIndicator priority="low" />
                  <span className="font-mono text-[10px] text-muted-foreground">Low</span>
                </div>
                <div className="rounded-lg border bg-card p-2 flex items-center gap-2">
                  <TaskPriorityIndicator priority="none" />
                  <span className="font-mono text-[10px] text-muted-foreground">None</span>
                </div>
              </div>
            </div>
          </div>
        </ComponentShowcase>
      </div>
    </SectionCard>
  )
}
