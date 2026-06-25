import { Badge } from '@/components/ui/badge'

interface TriggerBadgeProps {
  triggeredBy: 'manual' | 'self' | 'scheduled'
}

function mapTriggeredBy(triggeredBy: TriggerBadgeProps['triggeredBy']): {
  label: string
  variant: 'secondary' | 'info' | 'outline'
} {
  switch (triggeredBy) {
    case 'manual':
      return { label: 'Manual', variant: 'secondary' }
    case 'scheduled':
      return { label: 'Scheduled', variant: 'info' }
    case 'self':
      return { label: 'Self', variant: 'outline' }
  }
}

export function TriggerBadge({ triggeredBy }: TriggerBadgeProps) {
  const { label, variant } = mapTriggeredBy(triggeredBy)
  return <Badge variant={variant}>{label}</Badge>
}
