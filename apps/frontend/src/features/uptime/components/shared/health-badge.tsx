import { StatusBadge } from '@/components/shared/status-badge'
import type { MonitorState } from '@/features/uptime/types'

export function HealthBadge({ state }: { state?: MonitorState | null }) {
  const s = state ?? 'UNKNOWN'
  let status: 'success' | 'warning' | 'destructive' | 'muted' = 'muted'
  if (s === 'UP') status = 'success'
  else if (s === 'DEGRADED') status = 'warning'
  else if (s === 'DOWN') status = 'destructive'
  else if (s === 'PAUSED') status = 'muted'

  return (
    <StatusBadge status={status} data-testid={`health-badge-${s.toLowerCase()}`}>
      {s}
    </StatusBadge>
  )
}
