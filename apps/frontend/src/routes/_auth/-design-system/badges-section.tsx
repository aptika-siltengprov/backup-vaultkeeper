import { Badge } from '@/components/ui/badge'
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
  { variant: 'success' as const, label: 'Success' },
  { variant: 'muted' as const, label: 'Muted' },
  { variant: 'warning' as const, label: 'Warning' },
  { variant: 'info' as const, label: 'Info' },
]

export function BadgesSection() {
  return (
    <SectionCard
      id="section-badges"
      title="Badges & Indicators"
      description="Status indicators, tags, priority icons, and trigger type chips"
      badge="Primitive & Domain"
    >
      <div className="space-y-6">
        <ComponentShowcase
          title="Badge Variants"
          description="Semantic color coding for operational status and tag labels"
          tags={[
            'default',
            'secondary',
            'destructive',
            'outline',
            'success',
            'muted',
            'warning',
            'info',
          ]}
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
          title="Badge Sizing Scale"
          description="Compact height tiers: sm (h-4), default (h-5), and lg (h-6)"
          tags={['sm', 'default', 'lg']}
        >
          <div className="flex flex-wrap items-center gap-3">
            <Badge size="sm" variant="secondary">
              Small (sm, 16px)
            </Badge>
            <Badge size="default" variant="secondary">
              Default (20px)
            </Badge>
            <Badge size="lg" variant="secondary">
              Large (lg, 24px)
            </Badge>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Badges with Status Icons"
          description="Combining badges with RemixIcon glyphs for high-recognition status signals"
          tags={['Icons', 'Status']}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">
              <RiCheckboxCircleLine className="size-3" />
              Verified Target
            </Badge>
            <Badge variant="warning">
              <RiErrorWarningLine className="size-3" />
              Expiring Key
            </Badge>
            <Badge variant="destructive">
              <RiCloseCircleLine className="size-3" />
              Connection Failed
            </Badge>
            <Badge variant="info">
              <RiInformationLine className="size-3" />
              Cron Active
            </Badge>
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
            <div className="flex items-center gap-2 border p-2">
              <span className="font-mono text-xs text-muted-foreground">triggeredBy="manual":</span>
              <TriggerBadge triggeredBy="manual" />
            </div>
            <div className="flex items-center gap-2 border p-2">
              <span className="font-mono text-xs text-muted-foreground">
                triggeredBy="scheduled":
              </span>
              <TriggerBadge triggeredBy="scheduled" />
            </div>
            <div className="flex items-center gap-2 border p-2">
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
                <div className="border p-2">
                  <TaskPriorityIndicator priority="high" showLabel />
                </div>
                <div className="border p-2">
                  <TaskPriorityIndicator priority="medium" showLabel />
                </div>
                <div className="border p-2">
                  <TaskPriorityIndicator priority="low" showLabel />
                </div>
                <div className="border p-2">
                  <TaskPriorityIndicator priority="none" showLabel />
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold mb-2">
                Icon Only (showLabel=false, for tight table cells):
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <div className="border p-2 flex items-center gap-2">
                  <TaskPriorityIndicator priority="high" />
                  <span className="font-mono text-[10px] text-muted-foreground">High</span>
                </div>
                <div className="border p-2 flex items-center gap-2">
                  <TaskPriorityIndicator priority="medium" />
                  <span className="font-mono text-[10px] text-muted-foreground">Medium</span>
                </div>
                <div className="border p-2 flex items-center gap-2">
                  <TaskPriorityIndicator priority="low" />
                  <span className="font-mono text-[10px] text-muted-foreground">Low</span>
                </div>
                <div className="border p-2 flex items-center gap-2">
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
