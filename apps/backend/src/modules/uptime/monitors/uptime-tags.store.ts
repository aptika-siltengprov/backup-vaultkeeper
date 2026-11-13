import { db } from '../../../db.js'

export function syncMonitorTags(monitorId: number, tags: string[]): void {
  db.prepare('DELETE FROM uptime_monitor_tags WHERE monitor_id = ?').run(monitorId)

  const insertTagStmt = db.prepare('INSERT OR IGNORE INTO uptime_tags (name) VALUES (?)')
  const getTagStmt = db.prepare('SELECT id FROM uptime_tags WHERE name = ?')
  const insertLinkStmt = db.prepare(
    'INSERT OR IGNORE INTO uptime_monitor_tags (monitor_id, tag_id) VALUES (?, ?)',
  )

  const uniqueTags = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean)))

  for (const tag of uniqueTags) {
    insertTagStmt.run(tag)
    const row = getTagStmt.get(tag) as { id: number } | undefined
    if (row) {
      insertLinkStmt.run(monitorId, row.id)
    }
  }
}

export function getMonitorTags(monitorId: number): string[] {
  const rows = db
    .prepare(
      `SELECT t.name FROM uptime_tags t
       INNER JOIN uptime_monitor_tags mt ON t.id = mt.tag_id
       WHERE mt.monitor_id = ?
       ORDER BY t.name ASC`,
    )
    .all(monitorId) as Array<{ name: string }>
  return rows.map((r) => r.name)
}

export function listUptimeTags(): string[] {
  const rows = db.prepare('SELECT name FROM uptime_tags ORDER BY name ASC').all() as Array<{
    name: string
  }>
  return rows.map((r) => r.name)
}
