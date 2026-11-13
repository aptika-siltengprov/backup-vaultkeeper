import crypto from 'node:crypto'
import { db } from '../db.js'
import { logger } from '../utils/logger.js'
import { config } from '../config/index.js'
import { encrypt } from '../utils/encryption.js'
import { generateTriggerToken, generateKey, hashKey } from '../utils/crypto.js'
import { subHours } from './types.js'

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

  const targetS3Id = Number(
    insertTarget.run(
      'AWS S3 Primary Backups',
      's3',
      'active',
      'Primary production S3 bucket hosted in eu-central-1 Frankfurt',
      subHours(now, 24 * 60).toISOString(),
      nowIso,
      'https://s3.eu-central-1.amazonaws.com',
      'eu-central-1',
      'meeatwork-prod-backups',
      encrypt('AKIAIOSFODNN7EXAMPLE', secretKey),
      encrypt('wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', secretKey),
      'databases/',
      null,
      null,
      null,
      null,
      null,
      null,
    ).lastInsertRowid,
  )

  const targetSftpId = Number(
    insertTarget.run(
      'Offsite Hetzner StorageBox',
      'sftp',
      'active',
      'Offsite disaster recovery SFTP storage box (Hetzner FSN1)',
      subHours(now, 24 * 45).toISOString(),
      nowIso,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      'backup.storagebox.hetzner.com',
      22,
      'u328190',
      encrypt('sftp_mock_vault_pass_2026!', secretKey),
      '/home/backups/archive',
    ).lastInsertRowid,
  )

  const targetLocalId = Number(
    insertTarget.run(
      'Local NVMe Fast Snapshots',
      'local',
      'active',
      'High-speed local NVMe mount for hourly incremental snapshots',
      subHours(now, 24 * 30).toISOString(),
      nowIso,
      null,
      null,
      null,
      null,
      null,
      null,
      '/mnt/storage/meeatwork-snapshots',
      null,
      null,
      null,
      null,
      null,
    ).lastInsertRowid,
  )

  const targetR2Id = Number(
    insertTarget.run(
      'Cloudflare R2 Cold Archive',
      's3',
      'active',
      'Zero-egress object storage for long-term monthly compliance archives',
      subHours(now, 24 * 20).toISOString(),
      nowIso,
      'https://r2-customer-id.r2.cloudflarestorage.com',
      'auto',
      'meeatwork-cold-archive',
      encrypt('R2ACCESSKEYIDEXAMPLE99', secretKey),
      encrypt('r2SecretKeyExampleWithHighEntropyHashToken', secretKey),
      'cold-vault/',
      null,
      null,
      null,
      null,
      null,
      null,
    ).lastInsertRowid,
  )

  insertTarget.run(
    'Legacy Wasabi Vault (Deprecated)',
    's3',
    'inactive',
    'Decommissioned legacy storage target kept for audit trail',
    subHours(now, 24 * 120).toISOString(),
    subHours(now, 24 * 15).toISOString(),
    'https://s3.wasabisys.com',
    'eu-central-1',
    'legacy-meeatwork-vault',
    encrypt('WASABIACCESSKEYEX', secretKey),
    encrypt('wasabiSecretKeyWithHighEntropySaltString', secretKey),
    'legacy-archives/',
    null,
    null,
    null,
    null,
    null,
    null,
  )

  // =========================================================================
  // 2. Tags & Apps (7 Apps, 6 Tags, App Tags, Schedules)
  // =========================================================================
  logger.info('Seeding apps and tags...')
  const insertTag = db.prepare('INSERT INTO tags (name) VALUES (?)')
  const tagNames = ['production', 'database', 'critical', 'self-hosted', 'git', 'monitoring']
  const tagMap: Record<string, number> = {}
  for (const name of tagNames) {
    tagMap[name] = Number(insertTag.run(name).lastInsertRowid)
  }

  const insertApp = db.prepare(`
    INSERT INTO apps (
      name, url, description, status, logo_path,
      trigger_token_hash, trigger_token_encrypted,
      default_storage_target_id, backup_schedule, verification_schedule,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertAppTag = db.prepare('INSERT INTO app_tags (app_id, tag_id) VALUES (?, ?)')

  interface SeedAppDef {
    name: string
    url: string
    description: string
    status: 'active' | 'inactive'
    defaultTargetId: number
    backupSchedule: string
    verificationSchedule: string
    tags: string[]
  }

  const appsToSeed: SeedAppDef[] = [
    {
      name: 'PostgreSQL Production Cluster',
      url: 'https://db.internal.meeatwork.com',
      description: 'Primary relational database cluster powering all core business services',
      status: 'active',
      defaultTargetId: targetS3Id,
      backupSchedule: '0 2 * * *',
      verificationSchedule: '0 4 * * 0',
      tags: ['production', 'database', 'critical'],
    },
    {
      name: 'Nextcloud Workspace',
      url: 'https://cloud.meeatwork.com',
      description: 'Internal file sharing, documents sync, and calendar server',
      status: 'active',
      defaultTargetId: targetSftpId,
      backupSchedule: '30 2 * * *',
      verificationSchedule: '0 5 * * 0',
      tags: ['self-hosted', 'production'],
    },
    {
      name: 'GitLab CE Enterprise',
      url: 'https://git.internal.meeatwork.com',
      description: 'Self-hosted source code repositories, CI/CD runners, and package registry',
      status: 'active',
      defaultTargetId: targetS3Id,
      backupSchedule: '0 1 * * *',
      verificationSchedule: '0 3 * * 1',
      tags: ['development', 'critical', 'git'],
    },
    {
      name: 'Gitea Mirror & Packages',
      url: 'https://gitea.internal.meeatwork.com',
      description: 'Lightweight internal git mirrors and container registry cache',
      status: 'active',
      defaultTargetId: targetLocalId,
      backupSchedule: '0 3 * * *',
      verificationSchedule: '0 6 * * 0',
      tags: ['self-hosted', 'git'],
    },
    {
      name: 'Grafana & Prometheus',
      url: 'https://metrics.internal.meeatwork.com',
      description: 'Cluster metrics time-series snapshots and operational dashboards',
      status: 'active',
      defaultTargetId: targetR2Id,
      backupSchedule: '0 4 * * *',
      verificationSchedule: '0 7 * * 0',
      tags: ['monitoring', 'production'],
    },
    {
      name: 'Vaultwarden Password Vault',
      url: 'https://vault.internal.meeatwork.com',
      description: 'Encrypted organization password manager and security credentials vault',
      status: 'active',
      defaultTargetId: targetSftpId,
      backupSchedule: '0 */6 * * *',
      verificationSchedule: '0 0 * * *',
      tags: ['security', 'critical', 'production'],
    },
    {
      name: 'Staging API Microservices',
      url: 'https://api.staging.meeatwork.com',
      description: 'Pre-production test environment and ephemeral preview databases',
      status: 'inactive',
      defaultTargetId: targetLocalId,
      backupSchedule: '0 5 * * *',
      verificationSchedule: '0 6 * * 0',
      tags: ['database'],
    },
  ]

  const appIds: number[] = []
  for (const def of appsToSeed) {
    const rawToken = generateTriggerToken()
    const tokenHash = hashKey(rawToken)
    const tokenEncrypted = encrypt(rawToken, secretKey)

    const appId = Number(
      insertApp.run(
        def.name,
        def.url,
        def.description,
        def.status,
        null,
        tokenHash,
        tokenEncrypted,
        def.defaultTargetId,
        def.backupSchedule,
        def.verificationSchedule,
        subHours(now, 24 * 30).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )
    appIds.push(appId)

    for (const t of def.tags) {
      if (!tagMap[t]) {
        tagMap[t] = Number(insertTag.run(t).lastInsertRowid)
      }
      insertAppTag.run(appId, tagMap[t])
    }
  }

  // =========================================================================
  // 3. App Keys (8 keys: active, recently used, revoked)
  // =========================================================================
  logger.info('Seeding app keys...')
  const insertKey = db.prepare(`
    INSERT INTO app_keys (app_id, label, key_hash, key_prefix, last_used_at, revoked_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  const keysToSeed = [
    {
      appIndex: 0,
      label: 'Production DB Backup Daemon',
      lastUsedHours: 2,
      revoked: false,
    },
    {
      appIndex: 0,
      label: 'CI/CD Schema Test Runner',
      lastUsedHours: 48,
      revoked: false,
    },
    {
      appIndex: 1,
      label: 'Nextcloud Nightly Cron Agent',
      lastUsedHours: 3,
      revoked: false,
    },
    {
      appIndex: 2,
      label: 'GitLab Kubernetes Agent Key',
      lastUsedHours: 1,
      revoked: false,
    },
    {
      appIndex: 2,
      label: 'Deprecated Runner Token v1',
      lastUsedHours: 24 * 20,
      revoked: true,
    },
    {
      appIndex: 3,
      label: 'Gitea Mirror Webhook Key',
      lastUsedHours: 8,
      revoked: false,
    },
    {
      appIndex: 4,
      label: 'Prometheus Snapshot Push Token',
      lastUsedHours: 4,
      revoked: false,
    },
    {
      appIndex: 5,
      label: 'Vaultwarden Security Audit Worker',
      lastUsedHours: 24 * 10,
      revoked: true,
    },
  ]

  for (const k of keysToSeed) {
    const raw = generateKey()
    const prefix = raw.slice(0, 8)
    const h = hashKey(raw)
    const lastUsed = k.lastUsedHours ? subHours(now, k.lastUsedHours).toISOString() : null
    const revokedAt = k.revoked ? subHours(now, 24 * 3).toISOString() : null

    insertKey.run(
      appIds[k.appIndex],
      k.label,
      h,
      prefix,
      lastUsed,
      revokedAt,
      subHours(now, 24 * 25).toISOString(),
    )
  }

  // =========================================================================
  // 4. Backup Jobs (28 jobs) & Backup File Verifications (12 verifications)
  // =========================================================================
  logger.info('Seeding backup jobs and verifications...')
  const insertJob = db.prepare(`
    INSERT INTO backup_jobs (
      id, app_id, storage_target_id, triggered_by, status,
      triggered_at, started_at, completed_at, bytes_uploaded, duration_seconds,
      error_message, callback_url, file_name, file_path, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertVerif = db.prepare(`
    INSERT INTO backup_file_verifications (
      backup_job_id, status, verified_at, error_message, file_size_on_target, verified_by
    ) VALUES (?, ?, ?, ?, ?, ?)
  `)

  interface SeedJobDef {
    appIdx: number
    targetId: number
    triggeredBy: 'scheduled' | 'manual' | 'self'
    status: 'success' | 'failed' | 'in_progress' | 'rejected'
    hoursAgo: number
    durationSec: number
    bytes: number
    error?: string
    fileName?: string
  }

  const jobsToSeed: SeedJobDef[] = [
    {
      appIdx: 0,
      targetId: targetS3Id,
      triggeredBy: 'manual',
      status: 'in_progress',
      hoursAgo: 0.1,
      durationSec: 120,
      bytes: 1024 * 1024 * 850,
    },
    {
      appIdx: 2,
      targetId: targetS3Id,
      triggeredBy: 'scheduled',
      status: 'in_progress',
      hoursAgo: 0.2,
      durationSec: 340,
      bytes: 1024 * 1024 * 2300,
    },
    {
      appIdx: 0,
      targetId: targetS3Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 2,
      durationSec: 312,
      bytes: 4_294_967_296,
      fileName: 'prod-postgres-cluster-20261113-020000.sql.gz',
    },
    {
      appIdx: 1,
      targetId: targetSftpId,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 2.5,
      durationSec: 840,
      bytes: 12_884_901_888,
      fileName: 'nextcloud-data-20261113-023000.tar.zst',
    },
    {
      appIdx: 2,
      targetId: targetS3Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 5,
      durationSec: 420,
      bytes: 6_442_450_944,
      fileName: 'gitlab-backup-20261113-010000_gitlab_backup.tar',
    },
    {
      appIdx: 3,
      targetId: targetLocalId,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 6,
      durationSec: 95,
      bytes: 1_073_741_824,
      fileName: 'gitea-repositories-20261113-030000.zip',
    },
    {
      appIdx: 4,
      targetId: targetR2Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 7,
      durationSec: 62,
      bytes: 524_288_000,
      fileName: 'grafana-metrics-snapshot-20261113-040000.tar.gz',
    },
    {
      appIdx: 5,
      targetId: targetSftpId,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 8,
      durationSec: 18,
      bytes: 67_108_864,
      fileName: 'vaultwarden-db-20261113-000000.sqlite3',
    },
    {
      appIdx: 1,
      targetId: targetSftpId,
      triggeredBy: 'manual',
      status: 'failed',
      hoursAgo: 14,
      durationSec: 45,
      bytes: 0,
      error: 'SFTP connection reset by peer during upload of chunk 14',
    },
    {
      appIdx: 0,
      targetId: targetS3Id,
      triggeredBy: 'self',
      status: 'rejected',
      hoursAgo: 18,
      durationSec: 0,
      bytes: 0,
      error: 'Trigger rejected: concurrent maintenance window active on database',
    },
    {
      appIdx: 6,
      targetId: targetLocalId,
      triggeredBy: 'manual',
      status: 'failed',
      hoursAgo: 22,
      durationSec: 12,
      bytes: 0,
      error: 'Local disk space check warning: threshold exceeded on staging volume',
    },
    {
      appIdx: 3,
      targetId: targetLocalId,
      triggeredBy: 'self',
      status: 'rejected',
      hoursAgo: 26,
      durationSec: 0,
      bytes: 0,
      error: 'Self-backup skipped: another backup job was already queued',
    },
    {
      appIdx: 0,
      targetId: targetS3Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 26,
      durationSec: 305,
      bytes: 4_200_000_000,
      fileName: 'prod-postgres-cluster-20261112-020000.sql.gz',
    },
    {
      appIdx: 1,
      targetId: targetSftpId,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 27,
      durationSec: 810,
      bytes: 12_700_000_000,
      fileName: 'nextcloud-data-20261112-023000.tar.zst',
    },
    {
      appIdx: 2,
      targetId: targetS3Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 29,
      durationSec: 415,
      bytes: 6_350_000_000,
      fileName: 'gitlab-backup-20261112-010000_gitlab_backup.tar',
    },
    {
      appIdx: 5,
      targetId: targetSftpId,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 32,
      durationSec: 19,
      bytes: 66_500_000,
      fileName: 'vaultwarden-db-20261112-180000.sqlite3',
    },
    {
      appIdx: 0,
      targetId: targetS3Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 50,
      durationSec: 298,
      bytes: 4_150_000_000,
      fileName: 'prod-postgres-cluster-20261111-020000.sql.gz',
    },
    {
      appIdx: 1,
      targetId: targetSftpId,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 51,
      durationSec: 825,
      bytes: 12_500_000_000,
      fileName: 'nextcloud-data-20261111-023000.tar.zst',
    },
    {
      appIdx: 2,
      targetId: targetS3Id,
      triggeredBy: 'manual',
      status: 'success',
      hoursAgo: 60,
      durationSec: 430,
      bytes: 6_300_000_000,
      fileName: 'gitlab-backup-20261110-150000_manual.tar',
    },
    {
      appIdx: 3,
      targetId: targetLocalId,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 74,
      durationSec: 90,
      bytes: 1_050_000_000,
      fileName: 'gitea-repositories-20261110-030000.zip',
    },
    {
      appIdx: 0,
      targetId: targetS3Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 98,
      durationSec: 310,
      bytes: 4_100_000_000,
      fileName: 'prod-postgres-cluster-20261109-020000.sql.gz',
    },
    {
      appIdx: 4,
      targetId: targetR2Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 103,
      durationSec: 58,
      bytes: 510_000_000,
      fileName: 'grafana-metrics-snapshot-20261109-040000.tar.gz',
    },
    {
      appIdx: 5,
      targetId: targetSftpId,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 120,
      durationSec: 21,
      bytes: 65_800_000,
      fileName: 'vaultwarden-db-20261108-000000.sqlite3',
    },
    {
      appIdx: 0,
      targetId: targetS3Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 146,
      durationSec: 300,
      bytes: 4_050_000_000,
      fileName: 'prod-postgres-cluster-20261107-020000.sql.gz',
    },
    {
      appIdx: 1,
      targetId: targetSftpId,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 170,
      durationSec: 790,
      bytes: 12_200_000_000,
      fileName: 'nextcloud-data-20261106-023000.tar.zst',
    },
    {
      appIdx: 2,
      targetId: targetS3Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 218,
      durationSec: 405,
      bytes: 6_200_000_000,
      fileName: 'gitlab-backup-20261104-010000_gitlab_backup.tar',
    },
    {
      appIdx: 0,
      targetId: targetS3Id,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 266,
      durationSec: 295,
      bytes: 3_980_000_000,
      fileName: 'prod-postgres-cluster-20261102-020000.sql.gz',
    },
    {
      appIdx: 5,
      targetId: targetSftpId,
      triggeredBy: 'scheduled',
      status: 'success',
      hoursAgo: 314,
      durationSec: 20,
      bytes: 64_000_000,
      fileName: 'vaultwarden-db-20261031-000000.sqlite3',
    },
  ]

  const successfulJobIds: { id: string; bytes: number; hoursAgo: number }[] = []

  for (const job of jobsToSeed) {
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
      appIds[job.appIdx],
      job.targetId,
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
