export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return ''
  const rounded = Math.round(seconds)
  const mins = Math.floor(rounded / 60)
  const secs = rounded % 60
  if (mins === 0) {
    return `${secs}s`
  }
  return `${mins}m ${secs}s`
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return ''
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  const val = bytes / Math.pow(k, i)
  if (i === 0) {
    return `${bytes} B`
  }
  return `${parseFloat(val.toFixed(1))} ${sizes[i]}`
}

export function formatIncidentDuration(
  seconds: number | null | undefined,
  fallback = 'Ongoing',
): string {
  if (seconds === null || seconds === undefined) return fallback
  const rounded = Math.round(seconds)
  if (rounded < 60) return `${rounded}s`
  const mins = Math.floor(rounded / 60)
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  const remainingMins = mins % 60
  if (remainingMins === 0) return `${hours}h`
  return `${hours}h ${remainingMins}m`
}

export function formatLatency(ms: number | null | undefined, fallback = '—'): string {
  if (ms === null || ms === undefined) return fallback
  return `${Number(ms.toFixed(1))} ms`
}

export function formatPercentage(pct: number | null | undefined, fallback = '—'): string {
  if (pct === null || pct === undefined) return fallback
  return `${Number(pct.toFixed(1))}%`
}
