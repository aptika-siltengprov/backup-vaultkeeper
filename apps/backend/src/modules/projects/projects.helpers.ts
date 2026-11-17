import fs from 'node:fs'
import path from 'node:path'
import { db } from '../../db.js'
import { config } from '../../config/index.js'
import { generateTriggerToken, hashKey } from '../../utils/crypto.js'
import { encrypt } from '../../utils/encryption.js'
import { getLogoUploadDir } from '../backup/index.js'

export function getTagsForProject(projectId: number): string[] {
  const rows = db
    .prepare(
      `
      SELECT t.name
      FROM tags t
      INNER JOIN project_tags pt ON pt.tag_id = t.id
      WHERE pt.project_id = ?
      ORDER BY t.name ASC
    `,
    )
    .all(projectId) as { name: string }[]
  return rows.map((r) => r.name)
}

export function syncProjectTags(projectId: number, tags: string[]): void {
  const uniqueTags = [...new Set(tags.map((t) => t.trim()).filter(Boolean))]
  db.prepare('DELETE FROM project_tags WHERE project_id = ?').run(projectId)

  const insertTag = db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)')
  const getTagId = db.prepare('SELECT id FROM tags WHERE name = ?')
  const insertJoin = db.prepare('INSERT INTO project_tags (project_id, tag_id) VALUES (?, ?)')

  for (const tagName of uniqueTags) {
    insertTag.run(tagName)
    const tagRow = getTagId.get(tagName) as { id: number }
    insertJoin.run(projectId, tagRow.id)
  }
}

export function listAllProjectTags(): string[] {
  const rows = db.prepare('SELECT name FROM tags ORDER BY name ASC').all() as { name: string }[]
  return rows.map((r) => r.name)
}

export function deleteLogoFile(logoPath: string | null | undefined): void {
  if (!logoPath) return
  const filename = path.basename(logoPath)
  const filePath = path.join(getLogoUploadDir(), filename)
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath)
  }
}

export function createEncryptedTriggerToken(): {
  plainToken: string
  hash: string
  encrypted: string
} {
  const plainToken = generateTriggerToken()
  return {
    plainToken,
    hash: hashKey(plainToken),
    encrypted: encrypt(plainToken, config.betterAuthSecret),
  }
}
