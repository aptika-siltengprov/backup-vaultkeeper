import { db } from '../../db.js'
import { abortOpenMultipartUploadForJob, rejectInFlightJobsForProject } from '../backup/index.js'
import { clearPendingQueueForProject } from '../uptime/index.js'
import { AppError } from '../../utils/app-error.js'
import {
  createEncryptedTriggerToken,
  deleteLogoFile,
  getTagsForProject,
  listAllProjectTags,
  syncProjectTags,
} from './projects.helpers.js'
import type {
  CreateProjectInput,
  UpdateProjectInput,
  ProjectRecord,
  ProjectDetails,
} from './projects.schemas.js'

export { listAllProjectTags }

interface ProjectRow {
  id: number
  name: string
  key: string
  emoji: string
  description: string | null
  overview_markdown: string
  logo_path: string | null
  url: string | null
  trigger_token_hash: string | null
  trigger_token_encrypted: string | null
  default_storage_target_id: number | null
  backup_schedule: string | null
  expected_backup_interval_hours: number | null
  verification_schedule: string | null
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
    description: row.description ?? null,
    overviewMarkdown: row.overview_markdown,
    logoPath: row.logo_path ?? null,
    url: row.url ?? null,
    hasTriggerToken: Boolean(row.trigger_token_hash),
    defaultStorageTargetId: row.default_storage_target_id ?? null,
    backupSchedule: row.backup_schedule ?? null,
    expectedBackupIntervalHours: row.expected_backup_interval_hours ?? null,
    verificationSchedule: row.verification_schedule ?? null,
    tags: getTagsForProject(row.id),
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

export function createProject(
  input: CreateProjectInput & { logoPath?: string | null },
): ProjectRecord & { trigger_token?: string } {
  const existingKey = db.prepare('SELECT id FROM projects WHERE key = ?').get(input.key)
  if (existingKey) {
    throw new AppError(`Project key '${input.key}' already in use`, 409)
  }

  const existingName = db
    .prepare('SELECT id FROM projects WHERE name = ? COLLATE NOCASE')
    .get(input.name)
  if (existingName) {
    throw new AppError(`Project name '${input.name}' already in use`, 409)
  }

  const now = new Date().toISOString()
  const emoji = input.emoji ?? '📦'
  const description = input.description ?? null
  const overviewMarkdown = input.overviewMarkdown ?? ''

  let triggerTokenHash: string | null = null
  let triggerTokenEncrypted: string | null = null
  let generatedPlainToken: string | undefined

  if (input.url) {
    const token = createEncryptedTriggerToken()
    generatedPlainToken = token.plainToken
    triggerTokenHash = token.hash
    triggerTokenEncrypted = token.encrypted
  }

  const created = db.transaction(() => {
    const stmt = db.prepare(`
      INSERT INTO projects (
        name, key, emoji, description, overview_markdown, logo_path,
        url, trigger_token_hash, trigger_token_encrypted,
        default_storage_target_id, backup_schedule, verification_schedule,
        expected_backup_interval_hours,
        task_seq, archived_at, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
    `)
    const info = stmt.run(
      input.name,
      input.key,
      emoji,
      description,
      overviewMarkdown,
      input.logoPath ?? null,
      input.url ?? null,
      triggerTokenHash,
      triggerTokenEncrypted,
      input.defaultStorageTargetId ?? null,
      input.backupSchedule ?? null,
      input.verificationSchedule ?? null,
      input.expectedBackupIntervalHours ?? null,
      now,
      now,
    )
    const projectId = Number(info.lastInsertRowid)
    if (input.tags) {
      syncProjectTags(projectId, input.tags)
    }
    return db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as ProjectRow
  })()

  const record = mapRow(created)
  return generatedPlainToken ? { ...record, trigger_token: generatedPlainToken } : record
}

export function updateProject(
  projectId: number,
  input: UpdateProjectInput & { logoPath?: string | null },
): ProjectRecord & { trigger_token?: string } {
  const current = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as
    ProjectRow | undefined
  if (!current) {
    throw new AppError('Project not found', 404)
  }

  const isArchiving = input.archived === true && current.archived_at === null
  const isUnarchiving = input.archived === false && current.archived_at !== null

  const hasFieldMutations =
    input.name !== undefined ||
    input.emoji !== undefined ||
    input.description !== undefined ||
    input.overviewMarkdown !== undefined ||
    input.tags !== undefined ||
    input.clearLogo !== undefined ||
    input.logoPath !== undefined ||
    input.url !== undefined ||
    input.defaultStorageTargetId !== undefined ||
    input.backupSchedule !== undefined ||
    input.verificationSchedule !== undefined ||
    input.expectedBackupIntervalHours !== undefined

  if (current.archived_at !== null && !isUnarchiving && hasFieldMutations) {
    throw new AppError('Cannot modify an archived project until it is restored', 400)
  }

  if (input.name !== undefined) {
    const existingName = db
      .prepare('SELECT id FROM projects WHERE name = ? COLLATE NOCASE AND id != ?')
      .get(input.name, projectId)
    if (existingName) {
      throw new AppError(`Project name '${input.name}' already in use`, 409)
    }
  }

  const now = new Date().toISOString()
  let archivedAt = current.archived_at
  if (isArchiving) {
    archivedAt = now
  } else if (isUnarchiving) {
    archivedAt = null
  }

  const nextName = input.name ?? current.name
  const nextEmoji = input.emoji ?? current.emoji
  const nextDescription = input.description !== undefined ? input.description : current.description
  const nextOverview = input.overviewMarkdown ?? current.overview_markdown
  let nextLogoPath = current.logo_path
  let logoPathToDelete: string | null = null
  if (input.clearLogo) {
    logoPathToDelete = current.logo_path
    nextLogoPath = null
  } else if (input.logoPath !== undefined) {
    if (current.logo_path && current.logo_path !== input.logoPath) {
      logoPathToDelete = current.logo_path
    }
    nextLogoPath = input.logoPath
  }

  const nextUrl = input.url !== undefined ? input.url : current.url
  const nextDefaultStorageTargetId =
    input.defaultStorageTargetId !== undefined
      ? input.defaultStorageTargetId
      : current.default_storage_target_id
  const nextBackupSchedule =
    input.backupSchedule !== undefined ? input.backupSchedule : current.backup_schedule
  const nextVerificationSchedule =
    input.verificationSchedule !== undefined
      ? input.verificationSchedule
      : current.verification_schedule
  const nextExpectedBackupIntervalHours =
    input.expectedBackupIntervalHours !== undefined
      ? input.expectedBackupIntervalHours
      : current.expected_backup_interval_hours

  let nextTriggerTokenHash = current.trigger_token_hash
  let nextTriggerTokenEncrypted = current.trigger_token_encrypted
  let generatedPlainToken: string | undefined

  if (nextUrl && !current.trigger_token_hash) {
    const token = createEncryptedTriggerToken()
    generatedPlainToken = token.plainToken
    nextTriggerTokenHash = token.hash
    nextTriggerTokenEncrypted = token.encrypted
  }

  let rejectedJobs: Array<{ id: string; storage_target_id: number }> = []
  const updated = db.transaction(() => {
    db.prepare(
      `
      UPDATE projects
      SET name = ?, emoji = ?, description = ?, overview_markdown = ?, logo_path = ?,
          url = ?, trigger_token_hash = ?, trigger_token_encrypted = ?,
          default_storage_target_id = ?, backup_schedule = ?, verification_schedule = ?,
          expected_backup_interval_hours = ?,
          archived_at = ?, updated_at = ?
      WHERE id = ?
    `,
    ).run(
      nextName,
      nextEmoji,
      nextDescription,
      nextOverview,
      nextLogoPath,
      nextUrl,
      nextTriggerTokenHash,
      nextTriggerTokenEncrypted,
      nextDefaultStorageTargetId,
      nextBackupSchedule,
      nextVerificationSchedule,
      nextExpectedBackupIntervalHours,
      archivedAt,
      now,
      projectId,
    )

    if (isArchiving) {
      rejectedJobs = rejectInFlightJobsForProject(projectId)
      clearPendingQueueForProject(projectId)
    }

    if (input.tags !== undefined) {
      syncProjectTags(projectId, input.tags)
    }

    return db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as ProjectRow
  })()

  for (const rejected of rejectedJobs) {
    void abortOpenMultipartUploadForJob(rejected.id, rejected.storage_target_id)
  }

  if (logoPathToDelete) {
    deleteLogoFile(logoPathToDelete)
  }

  const record = mapRow(updated)
  return generatedPlainToken ? { ...record, trigger_token: generatedPlainToken } : record
}

export function regenerateProjectTriggerToken(projectId: number): { trigger_token: string } {
  const current = db.prepare('SELECT id, archived_at FROM projects WHERE id = ?').get(projectId) as
    { id: number; archived_at: string | null } | undefined
  if (!current) {
    throw new AppError('Project not found', 404)
  }
  if (current.archived_at !== null) {
    throw new AppError('Cannot modify an archived project until it is restored', 400)
  }

  const { plainToken, hash, encrypted } = createEncryptedTriggerToken()
  const now = new Date().toISOString()

  db.prepare(
    `
    UPDATE projects
    SET trigger_token_hash = ?, trigger_token_encrypted = ?, updated_at = ?
    WHERE id = ?
  `,
  ).run(hash, encrypted, now, projectId)

  return { trigger_token: plainToken }
}

export function deleteProject(projectId: number): void {
  const row = db.prepare('SELECT logo_path FROM projects WHERE id = ?').get(projectId) as
    { logo_path: string | null } | undefined
  if (!row) {
    throw new AppError('Project not found', 404)
  }
  db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
  deleteLogoFile(row.logo_path)
}
