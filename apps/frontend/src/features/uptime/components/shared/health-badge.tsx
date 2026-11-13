import { Badge } from '@/components/ui/badge'
import type { MonitorState } from '@/features/uptime/types'

export function HealthBadge({ state }: { state?: MonitorState | null }) {
  const s = state ?? 'UNKNOWN'
  let variant: 'success' | 'warning' | 'destructive' | 'secondary' | 'outline' = 'secondary'
  if (s === 'UP') variant = 'success'
  else if (s === 'DEGRADED') variant = 'warning'
  else if (s === 'DOWN') variant = 'destructive'
  else if (s === 'PAUSED') variant = 'outline'

  return (
    <Badge variant={variant} data-testid={`health-badge-${s.toLowerCase()}`}>
      {s}
    </Badge>
  )
}
