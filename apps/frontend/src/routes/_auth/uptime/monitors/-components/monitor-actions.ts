import { RiDeleteBinLine, RiEditLine, RiPauseCircleLine, RiPlayCircleLine } from '@remixicon/react'
import type { ActionMenuItem } from '@/components/shared/action-menu'
import type { UptimeMonitor } from '@/types/uptime'

export interface MonitorActionHandlers {
  onEdit: (monitor: UptimeMonitor) => void
  onDelete: (monitor: UptimeMonitor) => void
  onTogglePause: (monitor: UptimeMonitor) => void
}

export function getMonitorActionItems(
  monitor: UptimeMonitor,
  handlers: MonitorActionHandlers,
): ActionMenuItem[] {
  const isPaused = monitor.isPaused || monitor.state === 'PAUSED'
  return [
    {
      label: isPaused ? 'Resume' : 'Pause',
      icon: isPaused ? RiPlayCircleLine : RiPauseCircleLine,
      onClick: () => handlers.onTogglePause(monitor),
    },
    {
      label: 'Edit',
      icon: RiEditLine,
      onClick: () => handlers.onEdit(monitor),
    },
    {
      label: 'Delete',
      icon: RiDeleteBinLine,
      variant: 'destructive',
      onClick: () => handlers.onDelete(monitor),
    },
  ]
}
