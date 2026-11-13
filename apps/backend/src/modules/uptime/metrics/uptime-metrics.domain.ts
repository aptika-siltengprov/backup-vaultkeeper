/**
 * Pure Functional Core for uptime metrics math
 */

export function computeP95(latencies: number[]): number | null {
  if (latencies.length === 0) return null
  const sorted = [...latencies].sort((a, b) => a - b)
  const rank = Math.ceil(0.95 * sorted.length) - 1
  return sorted[Math.max(0, rank)] ?? null
}

export function floorToHourIso(isoString: string): string {
  const d = new Date(isoString)
  d.setUTCMinutes(0, 0, 0)
  return d.toISOString()
}

export interface RollupStats {
  min: number | null
  max: number | null
  avg: number | null
  p95: number | null
}

export function calculateRollupAverages(latencies: number[]): RollupStats {
  if (latencies.length === 0) {
    return { min: null, max: null, avg: null, p95: null }
  }
  const min = Math.min(...latencies)
  const max = Math.max(...latencies)
  const avg = Math.round((latencies.reduce((a, b) => a + b, 0) / latencies.length) * 100) / 100
  const p95 = computeP95(latencies)
  return { min, max, avg, p95 }
}
