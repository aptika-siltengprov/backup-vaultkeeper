import crypto from 'node:crypto'
import { db } from '../db.js'
import { logger } from '../utils/logger.js'
import { config } from '../config/index.js'
import { encrypt } from '../utils/encryption.js'
import { generateKey, hashKey, generateTriggerToken } from '../utils/crypto.js'
import { createUser } from './auth-service.js'

export interface SeedProdOptions {
  clean?: boolean
  seedUsers?: boolean
}

function subHours(d: Date, hours: number): Date {
  return new Date(d.getTime() - hours * 3600_000)
}

function subMinutes(d: Date, minutes: number): Date {
  return new Date(d.getTime() - minutes * 60_000)
}

function addDaysUtc(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const d = new Date(Date.UTC(year, month - 1, day + days))
  return d.toISOString().slice(0, 10)
}

function floorToHourIso(isoString: string): string {
  const d = new Date(isoString)
  d.setUTCMinutes(0, 0, 0)
  return d.toISOString()
}

/**
 * Seeds a balanced, realistic production-like dataset into the database.
 * Does not make it too small (1-2 records) nor too large (thousands of rows).
 * Covers all UI states, statuses, tables, badges, and graphs across:
 * - Backup & Storage Management
 * - Task & Project Manager
 * - Uptime Monitoring Fleet, Checks, Metrics, and Incidents
 * - Team Operator Users
 */
export async function seedProdMockData(options: SeedProdOptions = {}): Promise<void> {
  const clean = options.clean ?? true
  const seedUsers = options.seedUsers ?? true

  logger.info('Starting production mock data seeding...')

  // 1. Seed auxiliary users asynchronously before the DB transaction (Better Auth tables)
  if (seedUsers) {
    await seedMockUsers()
  }

  // 2. Seed all relational entities in a single atomic synchronous transaction
  db.transaction(() => {
    if (clean) {
      clearExistingData()
    }

    const now = new Date()
    const nowIso = now.toISOString()
    const todayCal = nowIso.slice(0, 10)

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

    const secretKey = config.betterAuthSecret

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
      encrypt('wasabiSecretKeyExample', secretKey),
      'legacy/',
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
        backupSchedule: '0 2 * * *', // Daily 02:00
        verificationSchedule: '0 4 * * 0', // Sunday 04:00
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
        backupSchedule: '0 */6 * * *', // Every 6 hours
        verificationSchedule: '0 0 * * *', // Daily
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
      // In-progress active jobs (for active job counter on dashboard)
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

      // Recent successes across apps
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

      // Failures & Rejections (for dashboard contrast)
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

      // Past 2 to 14 days historic successful runs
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

    // 12 File Verifications on successful jobs
    for (let i = 0; i < Math.min(12, successfulJobIds.length); i++) {
      const item = successfulJobIds[i]
      const isFailed = i === 4 // Introduce 1 verification failure for realistic contrast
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

    // =========================================================================
    // 5. Task & Project Management (Projects, Milestones, Labels, Tasks, Subtasks)
    // =========================================================================
    logger.info('Seeding project management (projects, milestones, tasks)...')
    const insertProject = db.prepare(`
      INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)

    const pInfraId = Number(
      insertProject.run(
        'Core Infrastructure & Reliability',
        'INFRA',
        '🏗️',
        '# Core Infrastructure & SRE\n\nOrchestration, high-availability storage targets, automated backup testing, and cluster node lifecycle.',
        12,
        null,
        subHours(now, 24 * 45).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    const pSecId = Number(
      insertProject.run(
        'Security Hardening & Compliance',
        'SEC',
        '🔐',
        '# Security Hardening & Zero-Trust\n\nCredential rotation, TLS cipher suite enforcement, SSRF protections, and encrypted backups audit.',
        8,
        null,
        subHours(now, 24 * 30).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    const pDevId = Number(
      insertProject.run(
        'Developer Tooling & Platform',
        'DEV',
        '⚡',
        '# Developer Platform & Experience\n\nLocal development seeds, test harnesses, CI pipelines, and developer CLI utilities.',
        10,
        null,
        subHours(now, 24 * 20).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    // 1 Archived project to test archived project filters
    insertProject.run(
      'Legacy Microservices Migration',
      'LEGACY',
      '🏛️',
      'Completed monolith decommission and microservices cutover.',
      6,
      subHours(now, 24 * 10).toISOString(),
      subHours(now, 24 * 180).toISOString(),
      subHours(now, 24 * 10).toISOString(),
    )

    // Milestones (5 milestones: 3 open, 2 closed)
    const insertMilestone = db.prepare(`
      INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `)

    const mInfraQ4Id = Number(
      insertMilestone.run(
        pInfraId,
        'Q4 HA Storage Migration',
        addDaysUtc(todayCal, 14),
        'open',
        subHours(now, 24 * 20).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    const mInfraDrId = Number(
      insertMilestone.run(
        pInfraId,
        'Automated Disaster Recovery Drill',
        addDaysUtc(todayCal, 30),
        'open',
        subHours(now, 24 * 10).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    insertMilestone.run(
      pInfraId,
      'Q3 StorageBox Cutover',
      addDaysUtc(todayCal, -45),
      'closed',
      subHours(now, 24 * 90).toISOString(),
      subHours(now, 24 * 40).toISOString(),
    )

    const mSecAuditId = Number(
      insertMilestone.run(
        pSecId,
        'Annual SOC2 / ISO27001 Backup Audit',
        addDaysUtc(todayCal, 21),
        'open',
        subHours(now, 24 * 15).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    insertMilestone.run(
      pSecId,
      'Q2 Key Rotation & Secrets Scrub',
      addDaysUtc(todayCal, -60),
      'closed',
      subHours(now, 24 * 120).toISOString(),
      subHours(now, 24 * 55).toISOString(),
    )

    // Task Labels (8 labels matching the exact allowed color enum)
    const insertTaskLabel = db.prepare(`
      INSERT INTO task_labels (name, color, created_at) VALUES (?, ?, ?)
    `)
    const labelsData: Array<{
      name: string
      color: 'gray' | 'brown' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'red'
    }> = [
      { name: 'Bug', color: 'red' },
      { name: 'Feature', color: 'blue' },
      { name: 'Security', color: 'purple' },
      { name: 'DevOps', color: 'green' },
      { name: 'Documentation', color: 'yellow' },
      { name: 'Performance', color: 'orange' },
      { name: 'Database', color: 'brown' },
      { name: 'UI/UX', color: 'pink' },
    ]
    const labelIdMap: Record<string, number> = {}
    for (const l of labelsData) {
      labelIdMap[l.name] = Number(insertTaskLabel.run(l.name, l.color, nowIso).lastInsertRowid)
    }

    // Tasks (26 tasks across states, priorities, types, and due dates)
    const insertTask = db.prepare(`
      INSERT INTO tasks (
        project_id, task_number, title, description_markdown,
        status, priority, type, due_date, milestone_id, link, position,
        archived_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    const insertSubtask = db.prepare(`
      INSERT INTO subtasks (task_id, title, is_done, position, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `)

    const insertTaskLabelAssign = db.prepare(`
      INSERT INTO task_label_assignments (task_id, label_id) VALUES (?, ?)
    `)

    interface SeedTaskDef {
      projectId: number
      taskNum: number
      title: string
      desc: string
      status: 'backlog' | 'todo' | 'in_progress' | 'testing' | 'done'
      priority: 'none' | 'low' | 'medium' | 'high'
      type: 'feature' | 'bug' | 'chore'
      dueDate: string | null
      milestoneId: number | null
      labels: string[]
      subtasks?: Array<{ title: string; done: boolean }>
    }

    const tasksToSeed: SeedTaskDef[] = [
      // INFRA Tasks
      {
        projectId: pInfraId,
        taskNum: 1,
        title: 'Configure automated S3 lifecycle policy for 90-day cold transition',
        desc: 'Define bucket lifecycle rules to transition PostgreSQL full dumps older than 90 days to Glacier Flexible Retrieval.',
        status: 'in_progress',
        priority: 'high',
        type: 'feature',
        dueDate: todayCal, // Due TODAY -> tests My Focus "dueNext7Days"
        milestoneId: mInfraQ4Id,
        labels: ['DevOps', 'Feature'],
        subtasks: [
          { title: 'Draft Terraform S3 lifecycle configuration', done: true },
          { title: 'Apply staging lifecycle rules and verify dry-run', done: true },
          { title: 'Execute production plan with audit log', done: false },
        ],
      },
      {
        projectId: pInfraId,
        taskNum: 2,
        title: 'Fix transient SFTP timeout on large nextcloud archive upload',
        desc: 'Occasional connection reset by peer when uploading files >10GB. Tune ssh2 keepalive and socket buffer size.',
        status: 'in_progress',
        priority: 'high',
        type: 'bug',
        dueDate: addDaysUtc(todayCal, -2), // OVERDUE -> tests My Focus "overdue" alert!
        milestoneId: mInfraQ4Id,
        labels: ['Bug', 'Performance', 'DevOps'],
        subtasks: [
          { title: 'Reproduce with 12GB synthetic archive', done: true },
          { title: 'Implement client-side chunk streaming retry', done: false },
        ],
      },
      {
        projectId: pInfraId,
        taskNum: 3,
        title: 'Conduct quarterly disaster recovery restore drill',
        desc: 'Simulate complete loss of primary database and restore into isolated staging cluster from offsite Hetzner StorageBox.',
        status: 'todo',
        priority: 'high',
        type: 'chore',
        dueDate: addDaysUtc(todayCal, 5), // Next 7 days
        milestoneId: mInfraDrId,
        labels: ['DevOps', 'Security'],
      },
      {
        projectId: pInfraId,
        taskNum: 4,
        title: 'Evaluate NVMe local snapshot compression with zstd level 3',
        desc: 'Benchmark compression ratio and CPU overhead for local filesystem snapshots.',
        status: 'backlog',
        priority: 'low',
        type: 'feature',
        dueDate: null,
        milestoneId: null,
        labels: ['Performance'],
      },
      {
        projectId: pInfraId,
        taskNum: 5,
        title: 'Upgrade ssh2 library to patched version',
        desc: 'Security patch addressing SFTP connection packet reassembly.',
        status: 'done',
        priority: 'medium',
        type: 'chore',
        dueDate: addDaysUtc(todayCal, -10),
        milestoneId: mInfraQ4Id,
        labels: ['Security', 'DevOps'],
      },
      {
        projectId: pInfraId,
        taskNum: 6,
        title: 'Add webhook notification alert on backup failure to Discord/Slack',
        desc: 'Broadcast webhook payload to DevOps alerting channel when backup job state transitions to failed or rejected.',
        status: 'testing',
        priority: 'medium',
        type: 'feature',
        dueDate: addDaysUtc(todayCal, 3), // Next 7 days
        milestoneId: mInfraQ4Id,
        labels: ['Feature', 'DevOps'],
      },
      {
        projectId: pInfraId,
        taskNum: 7,
        title: 'Audit storage targets disk usage and capacity warnings',
        desc: 'Implement periodic target capacity queries and UI warning indicators when storage utilization exceeds 85%.',
        status: 'todo',
        priority: 'medium',
        type: 'feature',
        dueDate: addDaysUtc(todayCal, 12),
        milestoneId: mInfraQ4Id,
        labels: ['Feature', 'UI/UX'],
      },
      {
        projectId: pInfraId,
        taskNum: 8,
        title: 'Setup multi-region replication for S3 primary bucket',
        desc: 'Cross-region replication from Frankfurt to Stockholm for failover resilience.',
        status: 'backlog',
        priority: 'none',
        type: 'feature',
        dueDate: null,
        milestoneId: null,
        labels: ['DevOps'],
      },

      // SEC Tasks
      {
        projectId: pSecId,
        taskNum: 1,
        title: 'Rotate master AES-256 encryption keys for storage secrets',
        desc: 'Run secret re-encryption routine for all stored S3 access keys and SFTP passwords.',
        status: 'in_progress',
        priority: 'high',
        type: 'chore',
        dueDate: addDaysUtc(todayCal, -1), // OVERDUE -> tests My Focus "overdue"
        milestoneId: mSecAuditId,
        labels: ['Security', 'DevOps'],
        subtasks: [
          { title: 'Create encrypted backup of current auth.db', done: true },
          { title: 'Execute in-place migration dry-run', done: true },
          { title: 'Verify credential decryption through test suite', done: false },
        ],
      },
      {
        projectId: pSecId,
        taskNum: 2,
        title: 'Enforce strict TLS 1.3 on all S3 client endpoints',
        desc: 'Disallow TLS 1.0 and 1.1 handshakes in AWS SDK client configuration.',
        status: 'done',
        priority: 'high',
        type: 'chore',
        dueDate: addDaysUtc(todayCal, -5),
        milestoneId: mSecAuditId,
        labels: ['Security'],
      },
      {
        projectId: pSecId,
        taskNum: 3,
        title: 'Compile annual SOC2 backup integrity audit report',
        desc: 'Collate verification pass rates, job execution logs, and encryption verification certificates for auditor submission.',
        status: 'todo',
        priority: 'high',
        type: 'chore',
        dueDate: addDaysUtc(todayCal, 4), // Next 7 days
        milestoneId: mSecAuditId,
        labels: ['Documentation', 'Security'],
      },
      {
        projectId: pSecId,
        taskNum: 4,
        title: 'Audit App Key prefix entropy and rate limiting',
        desc: 'Verify that brute force attempts against key_prefix cannot leak token space.',
        status: 'done',
        priority: 'medium',
        type: 'chore',
        dueDate: addDaysUtc(todayCal, -14),
        milestoneId: mSecAuditId,
        labels: ['Security'],
      },
      {
        projectId: pSecId,
        taskNum: 5,
        title: 'Implement SSRF guard domain whitelist override',
        desc: 'Allow operator to whitelist specific internal CIDR ranges for on-premise webhook callbacks.',
        status: 'testing',
        priority: 'medium',
        type: 'feature',
        dueDate: addDaysUtc(todayCal, 2), // Next 7 days
        milestoneId: null,
        labels: ['Security', 'Feature'],
      },
      {
        projectId: pSecId,
        taskNum: 6,
        title: 'Implement automatic revocation of unused App Keys after 90 days',
        desc: 'Background cron job to flag stale keys with revoked_at timestamp.',
        status: 'backlog',
        priority: 'low',
        type: 'feature',
        dueDate: null,
        milestoneId: null,
        labels: ['Security'],
      },

      // DEV Tasks
      {
        projectId: pDevId,
        taskNum: 1,
        title: 'Build production mock data seeder with realistic entities',
        desc: 'Create idempotent, comprehensive seeder script generating storage targets, apps, backup jobs, projects, tasks, and uptime monitors.',
        status: 'in_progress',
        priority: 'high',
        type: 'feature',
        dueDate: todayCal, // Due TODAY
        milestoneId: null,
        labels: ['Feature', 'DevOps'],
        subtasks: [
          { title: 'Plan entity volume and domain distribution', done: true },
          { title: 'Implement prod-seed-service.ts', done: true },
          { title: 'Add CLI script and integration tests', done: false },
        ],
      },
      {
        projectId: pDevId,
        taskNum: 2,
        title: 'Optimize TanStack Table virtualization for 500+ backup history records',
        desc: 'Improve initial render speed and scroll smoothness on app backup history tab.',
        status: 'in_progress',
        priority: 'medium',
        type: 'chore',
        dueDate: addDaysUtc(todayCal, 6), // Next 7 days
        milestoneId: null,
        labels: ['Performance', 'UI/UX'],
      },
      {
        projectId: pDevId,
        taskNum: 3,
        title: 'Refactor breadcrumbs component to support deep router parameters',
        desc: 'Display human-readable app and project names instead of raw numeric IDs in header navigation.',
        status: 'done',
        priority: 'low',
        type: 'chore',
        dueDate: addDaysUtc(todayCal, -8),
        milestoneId: null,
        labels: ['UI/UX'],
      },
      {
        projectId: pDevId,
        taskNum: 4,
        title: 'Add dark mode contrast adjustments for status badges',
        desc: 'Ensure yellow and orange badge texts pass WCAG AAA contrast ratio on dark surface.',
        status: 'done',
        priority: 'medium',
        type: 'bug',
        dueDate: addDaysUtc(todayCal, -4),
        milestoneId: null,
        labels: ['UI/UX', 'Bug'],
      },
      {
        projectId: pDevId,
        taskNum: 5,
        title: 'Add CSV / JSON export for backup jobs audit table',
        desc: 'Provide one-click filtered export button on jobs table for compliance officers.',
        status: 'todo',
        priority: 'low',
        type: 'feature',
        dueDate: addDaysUtc(todayCal, 15),
        milestoneId: null,
        labels: ['Feature'],
      },
      {
        projectId: pDevId,
        taskNum: 6,
        title: 'Write end-to-end playwright smoke test suite for trigger modal',
        desc: 'Automate manual trigger dialog flow, validation, and real-time polling response.',
        status: 'testing',
        priority: 'medium',
        type: 'chore',
        dueDate: addDaysUtc(todayCal, 1), // Next 7 days
        milestoneId: null,
        labels: ['DevOps'],
      },
      {
        projectId: pDevId,
        taskNum: 7,
        title: 'Standardize Zod validation error messages on form inputs',
        desc: 'Align backend error JSON shape with TanStack Form field-level error renderers.',
        status: 'todo',
        priority: 'none',
        type: 'chore',
        dueDate: null,
        milestoneId: null,
        labels: ['UI/UX'],
      },
      {
        projectId: pDevId,
        taskNum: 8,
        title: 'Benchmark SQLite WAL mode under concurrent scheduler triggers',
        desc: 'Profile busy_timeout under simultaneous backup execution and metric inserts.',
        status: 'backlog',
        priority: 'low',
        type: 'chore',
        dueDate: null,
        milestoneId: null,
        labels: ['Performance', 'Database'],
      },
    ]

    for (let i = 0; i < tasksToSeed.length; i++) {
      const t = tasksToSeed[i]
      const taskId = Number(
        insertTask.run(
          t.projectId,
          t.taskNum,
          t.title,
          t.desc,
          t.status,
          t.priority,
          t.type,
          t.dueDate,
          t.milestoneId,
          '',
          i,
          null,
          subHours(now, 24 * 10).toISOString(),
          nowIso,
        ).lastInsertRowid,
      )

      for (const labelName of t.labels) {
        if (labelIdMap[labelName]) {
          insertTaskLabelAssign.run(taskId, labelIdMap[labelName])
        }
      }

      if (t.subtasks) {
        for (let sIdx = 0; sIdx < t.subtasks.length; sIdx++) {
          const st = t.subtasks[sIdx]
          insertSubtask.run(
            taskId,
            st.title,
            st.done ? 1 : 0,
            sIdx,
            subHours(now, 24 * 5).toISOString(),
            nowIso,
          )
        }
      }
    }

    // =========================================================================
    // 6. Uptime Monitoring Fleet, Checks, Metrics, and Incidents
    // =========================================================================
    logger.info('Seeding uptime monitoring fleet, checks, and metrics...')
    const insertUpProj = db.prepare(`
      INSERT INTO uptime_projects (name, slug, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `)

    const insertUpSvc = db.prepare(`
      INSERT INTO uptime_services (project_id, name, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `)

    const insertUpTag = db.prepare('INSERT INTO uptime_tags (name) VALUES (?)')
    const insertUpMonitorTag = db.prepare(
      'INSERT INTO uptime_monitor_tags (monitor_id, tag_id) VALUES (?, ?)',
    )

    const upTagNames = ['prod', 'critical', 'eu-west', 'api', 'public', 'internal']
    const upTagMap: Record<string, number> = {}
    for (const tn of upTagNames) {
      upTagMap[tn] = Number(insertUpTag.run(tn).lastInsertRowid)
    }

    const upProjCoreId = Number(
      insertUpProj.run(
        'Core Infrastructure',
        'core-infra',
        'Mission critical internal systems, database clusters, and auth gateway',
        subHours(now, 24 * 40).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    const upProjCustomer = Number(
      insertUpProj.run(
        'Customer Facing Systems',
        'customer-facing',
        'Public marketing website, customer API gateway, and docs portal',
        subHours(now, 24 * 35).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    const upProjInternal = Number(
      insertUpProj.run(
        'Internal Developer Platforms',
        'internal-platforms',
        'CI build runners, observability telemetry, and artifact repository',
        subHours(now, 24 * 25).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    // Services
    const svcCliId = Number(
      insertUpSvc.run(
        upProjCoreId,
        'API Gateway & Auth',
        'Better Auth edge proxy and routing gateway',
        subHours(now, 24 * 40).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    const svcDbId = Number(
      insertUpSvc.run(
        upProjCoreId,
        'PostgreSQL Cluster',
        'Primary database connection pool and replicas',
        subHours(now, 24 * 40).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    const svcWebId = Number(
      insertUpSvc.run(
        upProjCustomer,
        'Public Website',
        'Marketing landing pages and documentation portal',
        subHours(now, 24 * 35).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    const svcDashboardId = Number(
      insertUpSvc.run(
        upProjCustomer,
        'MeeAtWork Web Dashboard',
        'React SPA client web application',
        subHours(now, 24 * 35).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    const svcCId = Number(
      insertUpSvc.run(
        upProjInternal,
        'CI / CD Pipeline Service',
        'Continuous integration test runner queue',
        subHours(now, 24 * 25).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    // Monitors (8 monitors: 5 UP, 1 DEGRADED, 1 DOWN, 1 PAUSED)
    const insertMonitor = db.prepare(`
      INSERT INTO uptime_monitors (
        project_id, service_id, name, type, state, critical, environment,
        interval_seconds, timeout_ms, retry_attempts, retry_interval_ms, failure_threshold,
        degraded_threshold_ms, incident_on_degraded, target_url, target_host, target_port,
        http_method, http_accepted_status_codes, http_follow_redirects, http_verify_tls,
        auth_type, consecutive_failures, last_checked_at, last_response_time_ms,
        ssl_expires_at, ssl_days_remaining, ssl_warn_days, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    interface SeedMonitorDef {
      projId: number
      svcId: number
      name: string
      type: 'http' | 'tcp' | 'dns' | 'ssl'
      state: 'UP' | 'DEGRADED' | 'DOWN' | 'UNKNOWN' | 'PAUSED'
      critical: number
      targetUrl?: string
      targetHost?: string
      targetPort?: number
      lastRespMs: number
      consecutiveFailures: number
      degradedThresholdMs?: number
      sslDays?: number
      tags: string[]
    }

    const monitorsToSeed: SeedMonitorDef[] = [
      {
        projId: upProjCoreId,
        svcId: svcCliId,
        name: 'API Gateway /health endpoint',
        type: 'http',
        state: 'UP',
        critical: 1,
        targetUrl: 'https://api.meeatwork.com/health',
        lastRespMs: 42.5,
        consecutiveFailures: 0,
        degradedThresholdMs: 300,
        sslDays: 85,
        tags: ['prod', 'critical', 'api', 'eu-west'],
      },
      {
        projId: upProjCoreId,
        svcId: svcCliId,
        name: 'Auth Service Session Endpoint',
        type: 'http',
        state: 'DOWN', // Offline -> triggers active incident!
        critical: 1,
        targetUrl: 'https://api.meeatwork.com/api/auth/get-session',
        lastRespMs: 0,
        consecutiveFailures: 4,
        degradedThresholdMs: 400,
        sslDays: 85,
        tags: ['prod', 'critical', 'api'],
      },
      {
        projId: upProjCoreId,
        svcId: svcDbId,
        name: 'PostgreSQL Primary TCP 5432',
        type: 'tcp',
        state: 'UP',
        critical: 1,
        targetHost: 'db.internal.meeatwork.com',
        targetPort: 5432,
        lastRespMs: 8.2,
        consecutiveFailures: 0,
        tags: ['prod', 'critical', 'internal'],
      },
      {
        projId: upProjCustomer,
        svcId: svcWebId,
        name: 'Public Landing Page (HTTPS)',
        type: 'http',
        state: 'DEGRADED', // Elevated latency
        critical: 0,
        targetUrl: 'https://meeatwork.com',
        lastRespMs: 780.4,
        consecutiveFailures: 0,
        degradedThresholdMs: 500,
        sslDays: 9, // Triggers SSL Expiry Warning (< 14 days)!
        tags: ['public', 'prod'],
      },
      {
        projId: upProjCustomer,
        svcId: svcDashboardId,
        name: 'Web Dashboard Client Bundle',
        type: 'http',
        state: 'UP',
        critical: 1,
        targetUrl: 'https://app.meeatwork.com/version',
        lastRespMs: 65.1,
        consecutiveFailures: 0,
        degradedThresholdMs: 400,
        sslDays: 92,
        tags: ['public', 'prod', 'eu-west'],
      },
      {
        projId: upProjInternal,
        svcId: svcCId,
        name: 'CI Runner DNS Resolution',
        type: 'dns',
        state: 'UP',
        critical: 0,
        targetHost: 'git.internal.meeatwork.com',
        lastRespMs: 12.0,
        consecutiveFailures: 0,
        tags: ['internal'],
      },
      {
        projId: upProjCustomer,
        svcId: svcWebId,
        name: 'Wildcard SSL Certificate Renewal',
        type: 'ssl',
        state: 'UP',
        critical: 1,
        targetHost: 'meeatwork.com',
        targetPort: 443,
        lastRespMs: 24.3,
        consecutiveFailures: 0,
        sslDays: 76,
        tags: ['public', 'critical'],
      },
      {
        projId: upProjInternal,
        svcId: svcCId,
        name: 'Ephemeral Previews Worker',
        type: 'http',
        state: 'PAUSED', // Paused monitor
        critical: 0,
        targetUrl: 'https://preview.internal.meeatwork.com',
        lastRespMs: 0,
        consecutiveFailures: 0,
        tags: ['internal'],
      },
    ]

    const monitorIds: number[] = []
    const insertQueue = db.prepare(`
      INSERT INTO uptime_check_queue (monitor_id, status, scheduled_at, created_at)
      VALUES (?, 'pending', ?, ?)
    `)

    for (const m of monitorsToSeed) {
      const sslExp = m.sslDays ? addDaysUtc(todayCal, m.sslDays) + 'T00:00:00.000Z' : null
      const monId = Number(
        insertMonitor.run(
          m.projId,
          m.svcId,
          m.name,
          m.type,
          m.state,
          m.critical,
          'production',
          60, // 60s interval
          10000,
          1,
          5000,
          2,
          m.degradedThresholdMs ?? null,
          0,
          m.targetUrl ?? null,
          m.targetHost ?? null,
          m.targetPort ?? null,
          'GET',
          '200-299',
          1,
          1,
          'none',
          m.consecutiveFailures,
          m.state === 'PAUSED' ? null : subMinutes(now, 1).toISOString(),
          m.state === 'PAUSED' ? null : m.lastRespMs,
          sslExp,
          m.sslDays ?? null,
          14, // warn days
          subHours(now, 24 * 30).toISOString(),
          nowIso,
        ).lastInsertRowid,
      )
      monitorIds.push(monId)

      for (const t of m.tags) {
        if (upTagMap[t]) {
          insertUpMonitorTag.run(monId, upTagMap[t])
        }
      }

      // Populate queue
      insertQueue.run(monId, nowIso, nowIso)
    }

    // Check Results (15 recent checks per monitor to display rich latency breakdown graphs)
    const insertResult = db.prepare(`
      INSERT INTO uptime_check_results (
        monitor_id, state, status_code, response_time_ms,
        dns_time_ms, tcp_time_ms, tls_time_ms, ttfb_ms, response_size_bytes,
        error_message, checked_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    for (let mIdx = 0; mIdx < monitorIds.length; mIdx++) {
      const monId = monitorIds[mIdx]
      const mDef = monitorsToSeed[mIdx]
      if (mDef.state === 'PAUSED') continue

      for (let c = 15; c >= 1; c--) {
        const checkTime = subMinutes(now, c * 2)
        const isDown = mDef.state === 'DOWN' && c <= 8 // last 8 checks are DOWN
        const isDegraded = mDef.state === 'DEGRADED'

        const baseResp = isDown
          ? 0
          : isDegraded
            ? 750 + Math.random() * 80
            : 35 + Math.random() * 20
        const state = isDown ? 'DOWN' : isDegraded ? 'DEGRADED' : 'UP'
        const code = isDown ? 503 : 200
        const errMsg = isDown
          ? 'HTTP 503 Service Unavailable: upstream database connection pool exhausted'
          : null

        insertResult.run(
          monId,
          state,
          code,
          baseResp,
          isDown ? null : 4.5,
          isDown ? null : 8.2,
          isDown ? null : 12.1,
          isDown ? null : baseResp * 0.7,
          isDown ? 0 : 4096,
          errMsg,
          checkTime.toISOString(),
        )
      }
    }

    // Hourly Rollups (24 hourly rollup buckets per monitor covering the past 24 hours)
    const insertHourly = db.prepare(`
      INSERT INTO uptime_hourly_metrics (
        monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
        uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    for (let mIdx = 0; mIdx < monitorIds.length; mIdx++) {
      const monId = monitorIds[mIdx]
      const mDef = monitorsToSeed[mIdx]
      if (mDef.state === 'PAUSED') continue

      for (let h = 23; h >= 0; h--) {
        const bucketIso = floorToHourIso(subHours(now, h).toISOString())
        const total = 60
        let down = 0
        let degraded = 0
        let up = total

        if (mDef.state === 'DOWN' && h <= 1) {
          down = h === 0 ? 55 : 30
          up = total - down
        } else if (mDef.state === 'DEGRADED' && h <= 6) {
          degraded = 40
          up = total - degraded
        }

        const uptimePct = Number((((up + degraded) / total) * 100).toFixed(2))
        const baseAvg = mDef.state === 'DEGRADED' ? 680.0 : 45.0 + (h % 5) * 4
        const minResp = baseAvg * 0.8
        const maxResp = baseAvg * 1.6
        const p95Resp = baseAvg * 1.3

        insertHourly.run(
          monId,
          bucketIso,
          total,
          up,
          degraded,
          down,
          uptimePct,
          minResp,
          maxResp,
          baseAvg,
          p95Resp,
        )
      }
    }

    // Incidents & Timeline Events (1 Active Open incident, 2 Resolved historical incidents)
    const insertIncident = db.prepare(`
      INSERT INTO uptime_incidents (
        monitor_id, title, severity, status, source, started_at, resolved_at, duration_seconds, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    const insertEvent = db.prepare(`
      INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
      VALUES (?, ?, ?, ?)
    `)

    // Open Incident on Auth Monitor (id: monitorIds[1])
    const authMonId = monitorIds[1]
    const openIncStarted = subMinutes(now, 45)
    const openIncId = Number(
      insertIncident.run(
        authMonId,
        'Auth Service Session Endpoint Failing (HTTP 503)',
        'down',
        'open',
        'auto',
        openIncStarted.toISOString(),
        null,
        null,
        openIncStarted.toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    insertEvent.run(
      openIncId,
      'detected',
      'Monitor detected consecutive HTTP 503 responses across 3 retry probes.',
      openIncStarted.toISOString(),
    )
    insertEvent.run(
      openIncId,
      'opened',
      'Incident automatically escalated to severity DOWN.',
      openIncStarted.toISOString(),
    )
    insertEvent.run(
      openIncId,
      'note',
      'Engineering investigating database connection pool exhaustion on replica cluster.',
      subMinutes(now, 20).toISOString(),
    )

    // Resolved Incident 1: API Gateway degradation 2 days ago
    const apiMonId = monitorIds[0]
    const res1Started = subHours(now, 48)
    const res1Ended = subHours(now, 47.3)
    const res1Duration = Math.floor((res1Ended.getTime() - res1Started.getTime()) / 1000)

    const res1Id = Number(
      insertIncident.run(
        apiMonId,
        'High latency degradation on API Gateway /health',
        'degraded',
        'resolved',
        'auto',
        res1Started.toISOString(),
        res1Ended.toISOString(),
        res1Duration,
        res1Started.toISOString(),
        res1Ended.toISOString(),
      ).lastInsertRowid,
    )

    insertEvent.run(
      res1Id,
      'detected',
      'Response time exceeded degraded threshold (300ms) with p95 at 820ms.',
      res1Started.toISOString(),
    )
    insertEvent.run(
      res1Id,
      'opened',
      'Incident registered with severity DEGRADED.',
      res1Started.toISOString(),
    )
    insertEvent.run(
      res1Id,
      'recovered',
      'Traffic re-routed away from congested upstream edge node. Response time back under 40ms.',
      res1Ended.toISOString(),
    )
    insertEvent.run(
      res1Id,
      'resolved',
      'Incident resolved automatically after 10 consecutive healthy checks.',
      res1Ended.toISOString(),
    )

    // Resolved Incident 2: SSL Certificate renewal check
    const sslMonId = monitorIds[6]
    const res2Started = subHours(now, 120)
    const res2Ended = subHours(now, 119)
    const res2Duration = 3600

    const res2Id = Number(
      insertIncident.run(
        sslMonId,
        'Cert-Manager ACME challenge renew warning',
        'degraded',
        'resolved',
        'manual',
        res2Started.toISOString(),
        res2Ended.toISOString(),
        res2Duration,
        res2Started.toISOString(),
        res2Ended.toISOString(),
      ).lastInsertRowid,
    )

    insertEvent.run(
      res2Id,
      'opened',
      'Manual incident opened during DNS ACME renewal propagation delay.',
      res2Started.toISOString(),
    )
    insertEvent.run(
      res2Id,
      'resolved',
      'Cert-manager renewed Let’s Encrypt certificate successfully.',
      res2Ended.toISOString(),
    )

    // Self-Monitoring Heartbeats (scheduler & worker)
    const insertHeartbeat = db.prepare(`
      INSERT INTO uptime_system_heartbeats (component, last_heartbeat_at, last_execution_at, metadata_json)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(component) DO UPDATE SET
        last_heartbeat_at = excluded.last_heartbeat_at,
        last_execution_at = excluded.last_execution_at,
        metadata_json = excluded.metadata_json
    `)

    insertHeartbeat.run(
      'scheduler',
      subMinutes(now, 0.2).toISOString(),
      subMinutes(now, 0.2).toISOString(),
      JSON.stringify({ active_monitors: monitorIds.length, queue_scheduled: monitorIds.length }),
    )

    insertHeartbeat.run(
      'worker',
      subMinutes(now, 0.1).toISOString(),
      subMinutes(now, 0.1).toISOString(),
      JSON.stringify({ concurrency: 5, checks_executed_last_minute: 8 }),
    )

    logger.info('Database seeded successfully with balanced production mock dataset.')
  })()
}

/**
 * Creates auxiliary team operator users if they don't already exist.
 */
async function seedMockUsers(): Promise<void> {
  const mockUsers = [
    {
      email: 'alex.dev@meeatwork.local',
      name: 'Alex Developer',
      username: 'alexdev',
      password: 'DevSecurePassword2026!',
    },
    {
      email: 'sam.ops@meeatwork.local',
      name: 'Sam SRE',
      username: 'samops',
      password: 'OpsSecurePassword2026!',
    },
  ]

  for (const u of mockUsers) {
    try {
      const existing = db.prepare('SELECT id FROM user WHERE email = ?').get(u.email)
      if (!existing) {
        await createUser(u)
        logger.info(`Seeded mock operator user: ${u.email}`)
      }
    } catch (err) {
      // If user already exists or user creation failed, log and continue
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.toLowerCase().includes('already exists')) {
        logger.warn(`Could not seed mock user ${u.email}: ${msg}`)
      }
    }
  }
}

/**
 * Cleanly drops previous mock data while preserving the auth user/session tables.
 */
function clearExistingData(): void {
  logger.info('Clearing previous application records for fresh mock seeding...')

  // Drop child tables first in reverse dependency order
  const tables = [
    'uptime_incident_events',
    'uptime_incidents',
    'uptime_hourly_metrics',
    'uptime_check_results',
    'uptime_check_queue',
    'uptime_monitor_tags',
    'uptime_tags',
    'uptime_monitors',
    'uptime_services',
    'uptime_projects',
    'uptime_system_heartbeats',
    'subtasks',
    'task_label_assignments',
    'tasks',
    'task_labels',
    'milestones',
    'projects',
    'backup_file_verifications',
    'backup_jobs',
    'app_keys',
    'app_tags',
    'tags',
    'apps',
    'storage_targets',
  ]

  for (const table of tables) {
    db.prepare(`DELETE FROM ${table}`).run()
  }
}
