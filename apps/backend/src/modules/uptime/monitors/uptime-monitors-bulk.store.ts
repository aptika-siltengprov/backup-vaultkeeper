import { db } from '../../../db.js'
import type { BulkMonitorsInput } from '../schemas/monitors.schemas.js'
import { syncMonitorTags } from './uptime-tags.store.js'

export function bulkMonitors(input: BulkMonitorsInput): { success: boolean; count: number } {
  if (input.monitorIds.length === 0) {
    return { success: true, count: 0 }
  }

  const placeholders = input.monitorIds.map(() => '?').join(', ')
  const rows = db
    .prepare(`SELECT id FROM uptime_monitors WHERE id IN (${placeholders})`)
    .all(...input.monitorIds) as Array<{ id: number }>

  const validIds = rows.map((r) => r.id)
  if (validIds.length === 0) {
    return { success: true, count: 0 }
  }

  const now = new Date().toISOString()
  const validPlaceholders = validIds.map(() => '?').join(', ')

  const runBulk = db.transaction(() => {
    if (input.action === 'pause') {
      db.prepare(
        `UPDATE uptime_monitors SET state = 'PAUSED', updated_at = ? WHERE id IN (${validPlaceholders})`,
      ).run(now, ...validIds)
      db.prepare(`DELETE FROM uptime_check_queue WHERE monitor_id IN (${validPlaceholders})`).run(
        ...validIds,
      )
    } else if (input.action === 'resume') {
      db.prepare(
        `UPDATE uptime_monitors SET state = 'UNKNOWN', updated_at = ? WHERE id IN (${validPlaceholders})`,
      ).run(now, ...validIds)
      db.prepare(`DELETE FROM uptime_check_queue WHERE monitor_id IN (${validPlaceholders})`).run(
        ...validIds,
      )
    } else if (input.action === 'delete') {
      db.prepare(`DELETE FROM uptime_monitors WHERE id IN (${validPlaceholders})`).run(...validIds)
    } else if (input.action === 'set_tags') {
      for (const monId of validIds) {
        syncMonitorTags(monId, input.tags || [])
      }
    }
  })

  runBulk()
  return { success: true, count: validIds.length }
}
