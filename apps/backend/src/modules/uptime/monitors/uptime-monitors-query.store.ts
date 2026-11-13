import { db } from '../../../db.js'
import { calculateBatchAvailability } from '../metrics/uptime-metrics.store.js'
import type { MonitorRecord } from '../schemas/monitors.schemas.js'
import { formatMonitorRow, type RawMonitorRow } from './uptime-monitors.domain.js'

export interface ListMonitorsFilter {
  search?: string
  state?: string
  projectId?: number
  serviceId?: number
  environment?: string
  tag?: string
  type?: string
}

export function listMonitors(filters: ListMonitorsFilter = {}): MonitorRecord[] {
  const whereClauses: string[] = []
  const params: unknown[] = []

  if (filters.search) {
    const term = `%${filters.search}%`
    whereClauses.push('(m.name LIKE ? OR m.target_url LIKE ? OR m.target_host LIKE ?)')
    params.push(term, term, term)
  }

  if (filters.state) {
    whereClauses.push('m.state = ?')
    params.push(filters.state)
  }

  if (filters.projectId) {
    whereClauses.push('m.project_id = ?')
    params.push(filters.projectId)
  }

  if (filters.serviceId) {
    whereClauses.push('m.service_id = ?')
    params.push(filters.serviceId)
  }

  if (filters.environment) {
    whereClauses.push('m.environment = ?')
    params.push(filters.environment)
  }

  if (filters.type) {
    whereClauses.push('m.type = ?')
    params.push(filters.type)
  }

  if (filters.tag) {
    whereClauses.push(`EXISTS (
      SELECT 1 FROM uptime_monitor_tags mt
      JOIN uptime_tags t ON mt.tag_id = t.id
      WHERE mt.monitor_id = m.id AND t.name = ?
    )`)
    params.push(filters.tag)
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : ''
  const rows = db
    .prepare(
      `SELECT m.*, p.name AS project_name, s.name AS service_name
       FROM uptime_monitors m
       LEFT JOIN uptime_projects p ON m.project_id = p.id
       LEFT JOIN uptime_services s ON m.service_id = s.id
       ${whereSql}
       ORDER BY m.id DESC`,
    )
    .all(...params) as RawMonitorRow[]

  if (rows.length === 0) {
    return []
  }

  const monitorIds = rows.map((r) => r.id)
  const placeholders = monitorIds.map(() => '?').join(', ')

  const tagsByMonitorId = new Map<number, string[]>()
  const tagRows = db
    .prepare(
      `SELECT mt.monitor_id, t.name
       FROM uptime_tags t
       INNER JOIN uptime_monitor_tags mt ON t.id = mt.tag_id
       WHERE mt.monitor_id IN (${placeholders})
       ORDER BY t.name ASC`,
    )
    .all(...monitorIds) as Array<{ monitor_id: number; name: string }>

  for (const r of tagRows) {
    const list = tagsByMonitorId.get(r.monitor_id) || []
    list.push(r.name)
    tagsByMonitorId.set(r.monitor_id, list)
  }

  const twentyFourHoursAgoIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const uptimeByMonitorId = calculateBatchAvailability(monitorIds, twentyFourHoursAgoIso)

  return rows.map((row) =>
    formatMonitorRow(row, tagsByMonitorId.get(row.id) || [], uptimeByMonitorId.get(row.id) ?? null),
  )
}
