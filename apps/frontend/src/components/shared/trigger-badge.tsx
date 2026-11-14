import { StatusBadge } from '@/components/shared/status-badge'

interface TriggerBadgeProps {
  triggeredBy: 'manual' | 'self' | 'scheduled'
}

function mapTriggeredBy(triggeredBy: TriggerBadgeProps['triggeredBy']): {
  label: string
  status: 'muted' | 'info' | 'success'
} {
  switch (triggeredBy) {
    case 'manual':
      return { label: 'Manual', status: 'muted' }
    case 'scheduled':
      return { label: 'Scheduled', status: 'info' }
    case 'self':
      return { label: 'Self', status: 'success' }
  }
}

export function TriggerBadge({ triggeredBy }: TriggerBadgeProps) {
  const { label, status } = mapTriggeredBy(triggeredBy)
  return <StatusBadge status={status}>{label}</StatusBadge>
}
