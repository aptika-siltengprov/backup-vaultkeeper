import type { UptimeMonitor } from '@/types/uptime'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { ActionMenu, type ActionMenuItem } from '@/components/shared/action-menu'
import { HealthBadge } from '../../projects/-components/health-badge'
import { formatRelativeTime } from '@/lib/date'
import {
  RiAlertFill,
  RiEditLine,
  RiDeleteBinLine,
  RiPauseCircleLine,
  RiPlayCircleLine,
} from '@remixicon/react'

export interface MonitorCardProps {
  monitor: UptimeMonitor
  isSelected: boolean
  onSelect: (monitor: UptimeMonitor, selected: boolean) => void
  onEdit: (monitor: UptimeMonitor) => void
  onDelete: (monitor: UptimeMonitor) => void
  onTogglePause: (monitor: UptimeMonitor) => void
}

export function MonitorCard({
  monitor,
  isSelected,
  onSelect,
  onEdit,
  onDelete,
  onTogglePause,
}: MonitorCardProps) {
  const isPaused = monitor.isPaused || monitor.state === 'PAUSED'
  const actionItems: ActionMenuItem[] = [
    {
      label: isPaused ? 'Resume' : 'Pause',
      icon: isPaused ? RiPlayCircleLine : RiPauseCircleLine,
      onClick: () => onTogglePause(monitor),
    },
    {
      label: 'Edit',
      icon: RiEditLine,
      onClick: () => onEdit(monitor),
    },
    {
      label: 'Delete',
      icon: RiDeleteBinLine,
      variant: 'destructive',
      onClick: () => onDelete(monitor),
    },
  ]

  return (
    <Card className={isSelected ? 'border-primary shadow-xs' : undefined}>
      <CardHeader className="p-4 pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Checkbox
              checked={isSelected}
              onCheckedChange={(val) => onSelect(monitor, Boolean(val))}
              aria-label={`Select ${monitor.name}`}
            />
            <div>
              <div className="flex items-center gap-1.5 font-medium leading-none">
                <span>{monitor.name}</span>
                {monitor.isCritical && (
                  <Badge
                    variant="destructive"
                    className="px-1.5 py-0 text-[10px] uppercase font-semibold tracking-wider"
                  >
                    <RiAlertFill className="mr-0.5 size-3 inline" />
                    Critical
                  </Badge>
                )}
              </div>
              <span className="text-xs text-muted-foreground font-mono uppercase mt-0.5 inline-block">
                {monitor.type}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <HealthBadge state={monitor.state} />
            <ActionMenu items={actionItems} />
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 pt-1 space-y-2 text-xs">
        <div className="flex items-center justify-between text-muted-foreground">
          <span>Project / Service:</span>
          <span className="font-medium text-foreground">
            {monitor.projectName ?? 'Unknown'} / {monitor.serviceName ?? 'Unknown'}
          </span>
        </div>

        {monitor.environment && (
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Environment:</span>
            <Badge variant="outline" className="text-[11px] font-normal capitalize">
              {monitor.environment}
            </Badge>
          </div>
        )}

        <div className="flex items-center justify-between text-muted-foreground">
          <span>Response:</span>
          <span className="font-mono text-foreground">
            {monitor.responseTimeMs !== null && monitor.responseTimeMs !== undefined
              ? `${Math.round(monitor.responseTimeMs)} ms`
              : '—'}
          </span>
        </div>

        <div className="flex items-center justify-between text-muted-foreground">
          <span>Last Checked:</span>
          <span>{monitor.lastCheckAt ? formatRelativeTime(monitor.lastCheckAt) : 'Never'}</span>
        </div>

        {monitor.tags && monitor.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {monitor.tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="px-1.5 py-0 text-[10px]">
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
