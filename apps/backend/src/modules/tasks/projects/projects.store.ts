import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import type {
  CreateProjectInput,
  UpdateProjectInput,
  ProjectRecord,
  ProjectDetails,
} from './projects.schemas.js'

interface ProjectRow {
  id: number
  name: string
  key: string
  emoji: string
  overview_markdown: string
  task_seq: number
  archived_at: string | null
  created_at: string
  updated_at: string
}

function mapRow(row: ProjectRow): ProjectRecord {
  return {
    id: row.id,
    name: row.name,
    key: row.key,
    emoji: row.emoji,
    overviewMarkdown: row.overview_markdown,
    taskSeq: row.task_seq,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function listProjects(includeArchived = false): ProjectRecord[] {
  let query = 'SELECT * FROM projects'
  if (!includeArchived) {
    query += ' WHERE archived_at IS NULL'
  }
  query += ' ORDER BY created_at ASC'

  const rows = db.prepare(query).all() as ProjectRow[]
  return rows.map(mapRow)
}

export function getProjectById(projectId: number): ProjectDetails {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as
    ProjectRow | undefined
  if (!row) {
    throw new AppError('Project not found', 404)
  }

  const counts = db
    .prepare(
      `
      SELECT
        SUM(CASE WHEN archived_at IS NULL THEN 1 ELSE 0 END) as active_count,
        SUM(CASE WHEN archived_at IS NOT NULL THEN 1 ELSE 0 END) as archived_count
      FROM tasks
      WHERE project_id = ?
    `,
    )
    .get(projectId) as { active_count: number | null; archived_count: number | null }

  return {
    ...mapRow(row),
    activeTaskCount: counts?.active_count ?? 0,
    archivedTaskCount: counts?.archived_count ?? 0,
  }
}

export function createProject(input: CreateProjectInput): ProjectRecord {
  const existing = db.prepare('SELECT id FROM projects WHERE key = ?').get(input.key)
  if (existing) {
    throw new AppError(`Project key '${input.key}' already in use`, 409)
  }

  const now = new Date().toISOString()
  const emoji = input.emoji ?? '📦'
  const overviewMarkdown = input.overviewMarkdown ?? ''

  const stmt = db.prepare(`
    INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, 0, NULL, ?, ?)
  `)

  const info = stmt.run(input.name, input.key, emoji, overviewMarkdown, now, now)
  const created = db
    .prepare('SELECT * FROM projects WHERE id = ?')
    .get(info.lastInsertRowid) as ProjectRow
  return mapRow(created)
}

export function updateProject(projectId: number, input: UpdateProjectInput): ProjectRecord {
  const current = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as
    ProjectRow | undefined
  if (!current) {
    throw new AppError('Project not found', 404)
  }

  if (
    current.archived_at !== null &&
    (input.archived !== false ||
      input.name !== undefined ||
      input.emoji !== undefined ||
      input.overviewMarkdown !== undefined)
  ) {
    throw new AppError('Cannot modify an archived project until it is restored', 400)
  }

  const now = new Date().toISOString()
  const name = input.name !== undefined ? input.name : current.name
  const emoji = input.emoji !== undefined ? input.emoji : current.emoji
  const overviewMarkdown =
    input.overviewMarkdown !== undefined ? input.overviewMarkdown : current.overview_markdown

  let archivedAt = current.archived_at
  if (input.archived !== undefined) {
    archivedAt = input.archived ? (current.archived_at ?? now) : null
  }

  db.prepare(
    `
    UPDATE projects
    SET name = ?, emoji = ?, overview_markdown = ?, archived_at = ?, updated_at = ?
    WHERE id = ?
  `,
  ).run(name, emoji, overviewMarkdown, archivedAt, now, projectId)

  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as ProjectRow
  return mapRow(updated)
}

export function deleteProject(projectId: number): void {
  const current = db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId)
  if (!current) {
    throw new AppError('Project not found', 404)
  }

  db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
}
