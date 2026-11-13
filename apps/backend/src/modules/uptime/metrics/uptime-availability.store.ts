import { db } from '../../../db.js'
import { floorToHourIso } from './uptime-metrics.domain.js'

export interface CalculateAvailabilityOptions {
  monitorId?: number
  sinceIso: string
}

export function calculateBatchAvailability(
  monitorIds: number[],
  sinceIso: string,
): Map<number, number> {
  const uptimeByMonitorId = new Map<number, number>()
  if (monitorIds.length === 0) {
    return uptimeByMonitorId
  }

  const flooredHourIso = floorToHourIso(sinceIso)
  const placeholders = monitorIds.map(() => '?').join(', ')

  // 1. From hourly metrics
  const hourlyRows = db
    .prepare(
      `SELECT
         monitor_id,
         SUM(total_checks) AS total,
         SUM(up_checks + degraded_checks) AS up
       FROM uptime_hourly_metrics
       WHERE monitor_id IN (${placeholders}) AND hour_bucket >= ?
       GROUP BY monitor_id`,
    )
    .all(...monitorIds, flooredHourIso) as Array<{
    monitor_id: number
    total: number | null
    up: number | null
  }>

  for (const h of hourlyRows) {
    if (h.total && h.total > 0) {
      uptimeByMonitorId.set(h.monitor_id, Math.round(((h.up ?? 0) / h.total) * 10000) / 100)
    }
  }

  // 2. Fallback to raw checks for monitors without hourly metrics in window
  const missingHourlyIds = monitorIds.filter((id) => !uptimeByMonitorId.has(id))
  if (missingHourlyIds.length > 0) {
    const rawPlaceholders = missingHourlyIds.map(() => '?').join(', ')
    const rawRows = db
      .prepare(
        `SELECT
           monitor_id,
           COUNT(*) AS total,
           SUM(CASE WHEN state IN ('UP', 'DEGRADED') THEN 1 ELSE 0 END) AS up
         FROM uptime_check_results
         WHERE monitor_id IN (${rawPlaceholders}) AND checked_at >= ?
         GROUP BY monitor_id`,
      )
      .all(...missingHourlyIds, sinceIso) as Array<{
      monitor_id: number
      total: number
      up: number | null
    }>

    for (const rw of rawRows) {
      if (rw.total > 0) {
        uptimeByMonitorId.set(rw.monitor_id, Math.round(((rw.up ?? 0) / rw.total) * 10000) / 100)
      }
    }
  }

  return uptimeByMonitorId
}

export function calculateAvailability(options: CalculateAvailabilityOptions): number | null {
  if (options.monitorId !== undefined) {
    const batch = calculateBatchAvailability([options.monitorId], options.sinceIso)
    return batch.get(options.monitorId) ?? null
  }

  const flooredHourIso = floorToHourIso(options.sinceIso)

  const hourlyQuery = `
    SELECT
      SUM(total_checks) AS total,
      SUM(up_checks) AS up,
      SUM(degraded_checks) AS degraded
    FROM uptime_hourly_metrics
    WHERE hour_bucket >= ?
  `
  const hourlyParams: unknown[] = [flooredHourIso]

  const hourlySum = db.prepare(hourlyQuery).get(...hourlyParams) as {
    total: number | null
    up: number | null
    degraded: number | null
  }

  if (hourlySum && hourlySum.total && hourlySum.total > 0) {
    const total = hourlySum.total
    const up = (hourlySum.up ?? 0) + (hourlySum.degraded ?? 0)
    return Math.round((up / total) * 10000) / 100
  }

  const rawQuery = `
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN state IN ('UP', 'DEGRADED') THEN 1 ELSE 0 END) AS up
    FROM uptime_check_results
    WHERE checked_at >= ?
  `
  const rawParams: unknown[] = [options.sinceIso]

  const rawSum = db.prepare(rawQuery).get(...rawParams) as { total: number; up: number | null }

  if (rawSum && rawSum.total > 0) {
    const up = rawSum.up ?? 0
    return Math.round((up / rawSum.total) * 10000) / 100
  }

  return null
}
