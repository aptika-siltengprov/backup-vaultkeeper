import { db } from '../../../db.js'
import { computeIncidentDuration, formatDegradedMessage } from './uptime-incidents.domain.js'

export function openAutoIncident(
  monitorId: number,
  title: string,
  severity: 'down' | 'degraded',
  detectedMessage: string,
  openedMessage: string,
  nowIso: string,
): number {
  const insertInc = db.prepare(`
    INSERT INTO uptime_incidents (
      monitor_id, title, severity, status, source, started_at, created_at, updated_at
    ) VALUES (?, ?, ?, 'open', 'auto', ?, ?, ?) RETURNING id
  `)
  const incRow = insertInc.get(monitorId, title, severity, nowIso, nowIso, nowIso) as { id: number }

  db.prepare(
    `
    INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
    VALUES (?, 'detected', ?, ?), (?, 'opened', ?, ?)
  `,
  ).run(incRow.id, detectedMessage, nowIso, incRow.id, openedMessage, nowIso)

  return incRow.id
}

export function resolveAutoIncident(
  incidentId: number,
  startedAt: string,
  recoveredMessage: string,
  now: Date,
  nowIso: string,
): void {
  const durationSeconds = computeIncidentDuration(startedAt, now)
  db.prepare(
    `
    UPDATE uptime_incidents
    SET status = 'resolved', resolved_at = ?, duration_seconds = ?, updated_at = ?
    WHERE id = ?
  `,
  ).run(nowIso, durationSeconds, nowIso, incidentId)

  db.prepare(
    `
    INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
    VALUES (?, 'recovered', ?, ?), (?, 'resolved', ?, ?)
  `,
  ).run(incidentId, recoveredMessage, nowIso, incidentId, 'Incident automatically resolved', nowIso)
}

export interface SyncIncidentLifecycleInput {
  monitorId: number
  monitorName: string
  monitorType: string
  incidentOnDegraded: boolean
  sslWarnDays: number | null
  state: 'UP' | 'DOWN'
  isDegraded: boolean
  reachedFailureThreshold: boolean
  consecutiveFailures: number
  responseTimeMs: number
  errorMessage?: string | null
  sslDaysRemaining?: number
  now?: Date
  nowIso?: string
}

export function syncMonitorIncidentLifecycle(input: SyncIncidentLifecycleInput): void {
  const now = input.now ?? new Date()
  const nowIso = input.nowIso ?? now.toISOString()

  if (input.state === 'DOWN') {
    if (input.reachedFailureThreshold) {
      const openIncident = db
        .prepare(
          `
          SELECT id, severity FROM uptime_incidents
          WHERE monitor_id = ? AND status = 'open' AND source = 'auto'
        `,
        )
        .get(input.monitorId) as { id: number; severity: string } | undefined

      const failureReason = input.errorMessage || 'Check cycle failed'

      if (!openIncident) {
        openAutoIncident(
          input.monitorId,
          `${input.monitorName} is down`,
          'down',
          `Failure detected: ${failureReason}`,
          `Incident automatically opened: monitor reached ${input.consecutiveFailures} consecutive failure(s)`,
          nowIso,
        )
      } else if (openIncident.severity === 'degraded') {
        db.prepare(
          `
          UPDATE uptime_incidents
          SET severity = 'down', title = ?, updated_at = ?
          WHERE id = ?
        `,
        ).run(`${input.monitorName} is down`, nowIso, openIncident.id)

        db.prepare(
          `
          INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
          VALUES (?, 'detected', ?, ?)
        `,
        ).run(
          openIncident.id,
          `Failure detected: ${failureReason}. Escalated from degraded to down`,
          nowIso,
        )
      }
    }
  } else {
    // State is UP
    const openDownIncident = db
      .prepare(
        `
        SELECT id, started_at FROM uptime_incidents
        WHERE monitor_id = ? AND status = 'open' AND source = 'auto' AND severity = 'down'
      `,
      )
      .get(input.monitorId) as { id: number; started_at: string } | undefined

    if (openDownIncident) {
      resolveAutoIncident(
        openDownIncident.id,
        openDownIncident.started_at,
        `Service recovered: check passed (${input.responseTimeMs}ms)`,
        now,
        nowIso,
      )
    }

    if (input.isDegraded) {
      if (input.incidentOnDegraded) {
        const openDegradedIncident = db
          .prepare(
            `
            SELECT id FROM uptime_incidents
            WHERE monitor_id = ? AND status = 'open' AND source = 'auto'
          `,
          )
          .get(input.monitorId) as { id: number } | undefined

        if (!openDegradedIncident) {
          const detectedMessage = formatDegradedMessage(
            input.monitorType,
            input.responseTimeMs,
            input.sslDaysRemaining,
            input.sslWarnDays,
          )

          openAutoIncident(
            input.monitorId,
            `${input.monitorName} is degraded`,
            'degraded',
            detectedMessage,
            'Incident automatically opened: monitor entered DEGRADED state',
            nowIso,
          )
        }
      }
    } else {
      const openAutoInc = db
        .prepare(
          `
          SELECT id, started_at FROM uptime_incidents
          WHERE monitor_id = ? AND status = 'open' AND source = 'auto'
        `,
        )
        .get(input.monitorId) as { id: number; started_at: string } | undefined

      if (openAutoInc) {
        resolveAutoIncident(
          openAutoInc.id,
          openAutoInc.started_at,
          'Service check passed',
          now,
          nowIso,
        )
      }
    }
  }
}
