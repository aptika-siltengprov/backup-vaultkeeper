import { db } from '../../../db.js'
import { logger } from '../../../utils/logger.js'

export interface RetentionPruningResult {
  prunedResults: number
  prunedMetrics: number
}

/**
 * Retention cleanup:
 * - Prunes uptime_check_results older than 14 days
 * - Prunes uptime_hourly_metrics older than 365 days
 */
export function pruneUptimeRetention(now: Date = new Date()): RetentionPruningResult {
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000
  const oneYearMs = 365 * 24 * 60 * 60 * 1000

  const resultsCutoffIso = new Date(now.getTime() - fourteenDaysMs).toISOString()
  const metricsCutoffIso = new Date(now.getTime() - oneYearMs).toISOString()

  let prunedResults = 0
  let prunedMetrics = 0

  db.transaction(() => {
    const resResults = db
      .prepare('DELETE FROM uptime_check_results WHERE checked_at < ?')
      .run(resultsCutoffIso)
    prunedResults = resResults.changes

    const resMetrics = db
      .prepare('DELETE FROM uptime_hourly_metrics WHERE hour_bucket < ?')
      .run(metricsCutoffIso)
    prunedMetrics = resMetrics.changes
  })()

  logger.info(
    'Uptime retention pruning completed: %d raw results pruned, %d hourly metrics pruned',
    prunedResults,
    prunedMetrics,
  )

  return {
    prunedResults,
    prunedMetrics,
  }
}
