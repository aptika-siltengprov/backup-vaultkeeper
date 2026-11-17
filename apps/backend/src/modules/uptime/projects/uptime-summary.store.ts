import { db } from '../../../db.js'
import { computeAggregateHealth } from './uptime-projects.domain.js'

export interface UptimeProjectSummary {
  configured: boolean
  health: 'up' | 'degraded' | 'down' | 'unknown'
  monitorsUp: number
  monitorsTotal: number
  openIncidents: number
}

interface ServiceRow {
  project_id: number
}

interface MonitorRow {
  project_id: number
  state: string
  critical: number
}

interface IncidentAggRow {
  project_id: number
  open_count: number
}

export function getUptimeSummariesByProjectIds(
  projectIds: number[],
): Map<number, UptimeProjectSummary> {
  const result = new Map<number, UptimeProjectSummary>()
  if (projectIds.length === 0) return result

  for (const id of projectIds) {
    result.set(id, {
      configured: false,
      health: 'unknown',
      monitorsUp: 0,
      monitorsTotal: 0,
      openIncidents: 0,
    })
  }

  const placeholders = projectIds.map(() => '?').join(', ')

  const serviceRows = db
    .prepare(
      `SELECT DISTINCT project_id FROM uptime_services WHERE project_id IN (${placeholders})`,
    )
    .all(...projectIds) as ServiceRow[]

  for (const row of serviceRows) {
    const entry = result.get(row.project_id)
    if (entry) entry.configured = true
  }

  const monitorRows = db
    .prepare(
      `SELECT project_id, state, critical FROM uptime_monitors WHERE project_id IN (${placeholders})`,
    )
    .all(...projectIds) as MonitorRow[]

  const critStates = new Map<number, string[]>()
  for (const row of monitorRows) {
    const entry = result.get(row.project_id)
    if (!entry) continue
    entry.configured = true
    entry.monitorsTotal += 1
    if (row.state === 'UP') {
      entry.monitorsUp += 1
    }
    if (row.critical === 1) {
      const list = critStates.get(row.project_id) ?? []
      list.push(row.state)
      critStates.set(row.project_id, list)
    }
  }

  for (const [projectId, states] of critStates.entries()) {
    const entry = result.get(projectId)
    if (!entry) continue
    const agg = computeAggregateHealth(states as Parameters<typeof computeAggregateHealth>[0])
    entry.health =
      agg === 'DOWN' ? 'down' : agg === 'DEGRADED' ? 'degraded' : agg === 'UP' ? 'up' : 'unknown'
  }

  const incidentRows = db
    .prepare(
      `
      SELECT m.project_id, COUNT(*) AS open_count
      FROM uptime_incidents i
      JOIN uptime_monitors m ON m.id = i.monitor_id
      WHERE i.status = 'open' AND m.project_id IN (${placeholders})
      GROUP BY m.project_id
      `,
    )
    .all(...projectIds) as IncidentAggRow[]

  for (const row of incidentRows) {
    const entry = result.get(row.project_id)
    if (entry) entry.openIncidents = row.open_count
  }

  return result
}
