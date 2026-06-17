const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

function formatUnit(unit: Intl.RelativeTimeFormatUnit, value: number): string {
  return rtf.format(-value, unit)
}

export function formatTimeAgo(date: string | Date): string {
  const diffMs = Date.now() - new Date(date).getTime()

  const seconds = Math.floor(diffMs / 1000)
  if (seconds < 60) return 'just now'

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return formatUnit('minute', minutes)

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return formatUnit('hour', hours)

  const days = Math.floor(hours / 24)
  if (days < 30) return formatUnit('day', days)

  const months = Math.floor(days / 30)
  if (months < 12) return formatUnit('month', months)

  const years = Math.floor(months / 12)
  return formatUnit('year', years)
}

export function formatDate(dateStr: string): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(dateStr))
}
