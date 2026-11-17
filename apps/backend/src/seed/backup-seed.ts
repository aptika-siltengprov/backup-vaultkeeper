import crypto from 'node:crypto'
import { db } from '../db.js'
import { logger } from '../utils/logger.js'
import { config } from '../config/index.js'
import { encrypt } from '../utils/encryption.js'
import { generateTriggerToken, generateKey, hashKey } from '../utils/crypto.js'
import { subHours } from './types.js'
import { APPS_FIXTURES, APP_KEYS_FIXTURES } from './backup-fixtures.js'
import { BACKUP_JOBS_FIXTURES } from './backup-jobs-fixtures.js'
import { TARGET_DEFINITIONS, insertTargetRecord } from './backup-target-fixtures.js'

export function seedBackupDomain(now: Date = new Date()): void {
  const nowIso = now.toISOString()
  const secretKey = config.betterAuthSecret

  // =========================================================================
  // 1. Storage Targets (5 targets: S3 AWS, Hetzner SFTP, Local NVMe, R2, Wasabi)
  // =========================================================================
  logger.info('Seeding storage targets...')
  const insertTarget = db.prepare(`
    INSERT INTO storage_targets (
      name, type, status, description, created_at, updated_at,
      s3_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path,
      local_path, sftp_host, sftp_port, sftp_username, sftp_password, sftp_path
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const targetS3Id = insertTargetRecord(insertTarget, TARGET_DEFINITIONS.s3, now, secretKey)
  const targetSftpId = insertTargetRecord(insertTarget, TARGET_DEFINITIONS.sftp, now, secretKey)
  const targetLocalId = insertTargetRecord(insertTarget, TARGET_DEFINITIONS.local, now, secretKey)
  const targetR2Id = insertTargetRecord(insertTarget, TARGET_DEFINITIONS.r2, now, secretKey)
  insertTargetRecord(insertTarget, TARGET_DEFINITIONS.wasabi, now, secretKey)

  const targetMap: Record<string, number> = {
    s3: targetS3Id,
    sftp: targetSftpId,
    local: targetLocalId,
    r2: targetR2Id,
  }

  // =========================================================================
  // 2. Tags & Projects (7 Projects, 6 Tags, Project Tags, Schedules)
  // =========================================================================
  logger.info('Seeding projects and tags...')
  const insertTag = db.prepare('INSERT INTO tags (name) VALUES (?)')
  const tagNames = ['production', 'database', 'critical', 'self-hosted', 'git', 'monitoring']
  const tagMap: Record<string, number> = {}
  for (const name of tagNames) {
    tagMap[name] = Number(insertTag.run(name).lastInsertRowid)
  }

  const insertProject = db.prepare(`
    INSERT INTO projects (
      name, key, emoji, overview_markdown, task_seq, archived_at,
      url, description, logo_path,
      trigger_token_hash, trigger_token_encrypted,
      default_storage_target_id, backup_schedule, verification_schedule,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertProjectTag = db.prepare('INSERT INTO project_tags (project_id, tag_id) VALUES (?, ?)')

  const projectIds: number[] = []
  for (const def of APPS_FIXTURES) {
    const rawToken = generateTriggerToken()
    const tokenHash = hashKey(rawToken)
    const tokenEncrypted = encrypt(rawToken, secretKey)
    const archivedAt = def.status === 'inactive' ? subHours(now, 24 * 5).toISOString() : null

    const projectId = Number(
      insertProject.run(
        def.name,
        def.key,
        def.emoji,
        `# ${def.name}\n\n${def.description}`,
        0,
        archivedAt,
        def.url,
        def.description,
        null,
        tokenHash,
        tokenEncrypted,
        targetMap[def.targetKey],
        def.backupSchedule,
        def.verificationSchedule,
        subHours(now, 24 * 30).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )
    projectIds.push(projectId)

    for (const t of def.tags) {
      if (!tagMap[t]) {
        tagMap[t] = Number(insertTag.run(t).lastInsertRowid)
      }
      insertProjectTag.run(projectId, tagMap[t])
    }
  }

  // =========================================================================
  // 3. Backup Keys (8 keys: active, recently used, revoked)
  // =========================================================================
  logger.info('Seeding backup keys...')
  const insertKey = db.prepare(`
    INSERT INTO backup_keys (project_id, label, key_hash, key_prefix, last_used_at, revoked_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  for (const k of APP_KEYS_FIXTURES) {
    const raw = generateKey()
    const prefix = raw.slice(0, 8)
    const h = hashKey(raw)
    const lastUsed = k.lastUsedHours ? subHours(now, k.lastUsedHours).toISOString() : null
    const revokedAt = k.revoked ? subHours(now, 24 * 3).toISOString() : null

    insertKey.run(
      projectIds[k.appIndex],
      k.label,
      h,
      prefix,
      lastUsed,
      revokedAt,
      subHours(now, 24 * 25).toISOString(),
    )
  }

  // =========================================================================
  // 4. Backup Jobs & File Verifications
  // =========================================================================
  logger.info('Seeding backup jobs and verifications...')
  const insertJob = db.prepare(`
    INSERT INTO backup_jobs (
      id, project_id, storage_target_id, triggered_by, status,
      triggered_at, started_at, completed_at, bytes_uploaded, duration_seconds,
      error_message, callback_url, file_name, file_path, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertVerif = db.prepare(`
    INSERT INTO backup_file_verifications (
      backup_job_id, status, verified_at, error_message, file_size_on_target, verified_by
    ) VALUES (?, ?, ?, ?, ?, ?)
  `)

  const successfulJobIds: { id: string; bytes: number; hoursAgo: number }[] = []

  for (const job of BACKUP_JOBS_FIXTURES) {
    const jobId = `bk_${crypto.randomBytes(16).toString('hex')}`
    const trigDate = subHours(now, job.hoursAgo)
    const startDate = job.status !== 'rejected' ? new Date(trigDate.getTime() + 2000) : null
    const compDate =
      job.status === 'success' || job.status === 'failed' || job.status === 'rejected'
        ? new Date(trigDate.getTime() + job.durationSec * 1000 + 2000)
        : null

    const filePath = job.fileName ? `/backups/${job.fileName}` : null

    insertJob.run(
      jobId,
      projectIds[job.appIdx],
      targetMap[job.targetKey],
      job.triggeredBy,
      job.status,
      trigDate.toISOString(),
      startDate?.toISOString() ?? null,
      compDate?.toISOString() ?? null,
      job.bytes,
      job.durationSec,
      job.error ?? null,
      'https://callback.internal.meeatwork.com/hook',
      job.fileName ?? null,
      filePath,
      trigDate.toISOString(),
      compDate?.toISOString() ?? trigDate.toISOString(),
    )

    if (job.status === 'success' && job.fileName) {
      successfulJobIds.push({ id: jobId, bytes: job.bytes, hoursAgo: job.hoursAgo })
    }
  }

  for (let i = 0; i < Math.min(12, successfulJobIds.length); i++) {
    const item = successfulJobIds[i]
    const isFailed = i === 4
    const verifDate = subHours(now, Math.max(0, item.hoursAgo - 1))
    insertVerif.run(
      item.id,
      isFailed ? 'failed' : 'success',
      verifDate.toISOString(),
      isFailed ? 'Checksum mismatch between S3 head object and local hash' : null,
      isFailed ? null : item.bytes,
      i % 2 === 0 ? 'system' : 'user',
    )
  }
}
