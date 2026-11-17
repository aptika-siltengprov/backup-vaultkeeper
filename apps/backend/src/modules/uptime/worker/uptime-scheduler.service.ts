import { db } from '../../../db.js'
import { logger } from '../../../utils/logger.js'
import { pruneUptimeRetention } from './uptime-retention.service.js'

export interface UptimeSchedulerTickSummary {
  enqueued: number
  reclaimedLeases: number
  staleToUnknown: number
  timestamp: string
}

const RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000
let lastRetentionRunMs = 0

export function resetLastRetentionRunForTest(): void {
  lastRetentionRunMs = 0
}

/**
 * Runs a single 10-second tick for the uptime scheduler:
 * 1. Reclaims expired 'running' leases back to 'pending'.
 * 2. Transitions active monitors that have not checked in > 3x interval to UNKNOWN.
 * 3. Enqueues due monitors into uptime_check_queue.
 * 4. Records heartbeat for the 'scheduler' component.
 */
export function executeUptimeSchedulerTick(now: Date = new Date()): UptimeSchedulerTickSummary {
  const nowIso = now.toISOString()

  let enqueued = 0
  let reclaimedLeases = 0
  let staleToUnknown = 0

  db.transaction(() => {
    // 1. Reclaim expired running leases back to pending
    const reclaimStmt = db.prepare(`
      UPDATE uptime_check_queue
      SET status = 'pending', leased_until = NULL, worker_id = NULL
      WHERE status = 'running' AND leased_until <= ?
    `)
    const reclaimRes = reclaimStmt.run(nowIso)
    reclaimedLeases = reclaimRes.changes

    // 2. Transition active monitors not checked within 3x interval to UNKNOWN
    const staleStmt = db.prepare(`
      UPDATE uptime_monitors
      SET state = 'UNKNOWN', updated_at = ?
      WHERE state NOT IN ('PAUSED', 'UNKNOWN')
        AND last_checked_at IS NOT NULL
        AND (strftime('%s', ?) - strftime('%s', last_checked_at)) > (interval_seconds * 3)
        AND project_id IN (SELECT id FROM projects WHERE archived_at IS NULL)
    `)
    const staleRes = staleStmt.run(nowIso, nowIso)
    staleToUnknown = staleRes.changes

    // 3. Find due monitors (non-PAUSED, last_checked_at is null or now - last_checked_at >= interval_seconds)
    const dueMonitors = db
      .prepare(
        `
        SELECT id
        FROM uptime_monitors
        WHERE state != 'PAUSED'
          AND project_id IN (SELECT id FROM projects WHERE archived_at IS NULL)
          AND (
            last_checked_at IS NULL
            OR (strftime('%s', ?) - strftime('%s', last_checked_at)) >= interval_seconds
          )
      `,
      )
      .all(nowIso) as { id: number }[]

    const insertQueueStmt = db.prepare(`
      INSERT OR IGNORE INTO uptime_check_queue (monitor_id, status, scheduled_at, created_at)
      VALUES (?, 'pending', ?, ?)
    `)

    for (const mon of dueMonitors) {
      const res = insertQueueStmt.run(mon.id, nowIso, nowIso)
      if (res.changes > 0) {
        enqueued++
      }
    }

    // 4. Update system heartbeat for scheduler
    const metadata = JSON.stringify({
      last_tick_summary: {
        enqueued,
        reclaimedLeases,
        staleToUnknown,
      },
    })

    db.prepare(
      `
      INSERT INTO uptime_system_heartbeats (component, last_heartbeat_at, last_execution_at, metadata_json)
      VALUES ('scheduler', ?, ?, ?)
      ON CONFLICT(component) DO UPDATE SET
        last_heartbeat_at = excluded.last_heartbeat_at,
        last_execution_at = excluded.last_execution_at,
        metadata_json = excluded.metadata_json
    `,
    ).run(nowIso, nowIso, metadata)
  })()

  // 5. Daily maintenance: Prune retained raw results (>14d) and hourly metrics (>365d)
  // Runs outside the tick transaction and throttled to once per 24 hours.
  if (now.getTime() - lastRetentionRunMs >= RETENTION_INTERVAL_MS) {
    lastRetentionRunMs = now.getTime()
    pruneUptimeRetention(now)
  }

  logger.debug(
    'Uptime scheduler tick: enqueued=%d, reclaimed=%d, staleToUnknown=%d',
    enqueued,
    reclaimedLeases,
    staleToUnknown,
  )

  return {
    enqueued,
    reclaimedLeases,
    staleToUnknown,
    timestamp: nowIso,
  }
}
