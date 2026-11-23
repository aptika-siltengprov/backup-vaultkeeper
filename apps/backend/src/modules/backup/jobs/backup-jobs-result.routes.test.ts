import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'
import { createStorageTarget } from '../storage-targets/storage-targets.store.js'

const app = await buildApp()

describe('POST /api/backup-jobs/:id/result', () => {
  let projectId: number
  let backupKey: string
  let targetId: number
  let localDir: string

  beforeEach(() => {
    localDir = mkdtempSync(join(tmpdir(), 'backup-result-test-'))
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const now = new Date().toISOString()
    const p1 = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`Proj R ${suffix}`, `PR-${suffix}`, now, now)
    projectId = Number(p1.lastInsertRowid)

    backupKey = createBackupKey(projectId, 'test-key').key

    targetId = createStorageTarget({
      name: `local-r-${suffix}`,
      type: 'local',
      status: 'active',
      local_path: localDir,
    }).id
  })

  afterEach(() => {
    rmSync(localDir, { recursive: true, force: true })
  })

  function insertInProgressJob(id: string): void {
    const now = new Date().toISOString()
    const lease = new Date(Date.now() + 3600_000).toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, status, triggered_by, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'in_progress', 'manual', ?, ?, ?, ?, ?)`,
    ).run(id, projectId, projectId, targetId, now, now, lease, now, now)
  }

  it.each(['../evil.tar.gz', 'sub/dir/backup.tar.gz', 'sub\\backup.tar.gz', '..', '.', 'a/b'])(
    'rejects non-basename file_name %s with 400',
    async (badName) => {
      const jobId = `job-bad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      insertInProgressJob(jobId)

      const res = await request(app)
        .post(`/api/backup-jobs/${jobId}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({
          status: 'success',
          bytes_uploaded: 123,
          file_name: badName,
        })

      expect(res.status).toBe(400)
    },
  )

  it('records canonical file_path = <project_id>/<job_id>/<file_name> server-side', async () => {
    const jobId = `job-good-${Date.now()}`
    insertInProgressJob(jobId)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 1024,
        file_name: 'backup-2026.tar.gz',
        file_path: 'attacker/override/evil.tar.gz',
        sha256: 'a'.repeat(64),
      })

    expect(res.status).toBe(200)
    expect(res.body.file_name).toBe('backup-2026.tar.gz')
    expect(res.body.file_path).toBe(`${projectId}/${jobId}/backup-2026.tar.gz`)
  })

  it.each([undefined, null, 0, -5])(
    'rejects status=success when bytes_uploaded is %s with 400',
    async (badBytes) => {
      const jobId = `job-bytes-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      insertInProgressJob(jobId)

      const res = await request(app)
        .post(`/api/backup-jobs/${jobId}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({
          status: 'success',
          bytes_uploaded: badBytes,
          file_name: 'backup.tar.gz',
        })

      expect(res.status).toBe(400)
    },
  )

  it('rejects invalid sha256 format with 400', async () => {
    const jobId = `job-sha-${Date.now()}`
    insertInProgressJob(jobId)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 11,
        file_name: 'backup.tar.gz',
        sha256: 'not-a-valid-sha256',
      })

    expect(res.status).toBe(400)
  })

  it('rejects status success when sha256 is omitted with 400', async () => {
    const jobId = `job-sha-missing-${Date.now()}`
    insertInProgressJob(jobId)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 11,
        file_name: 'backup.tar.gz',
      })

    expect(res.status).toBe(400)
  })

  it('verifies local file size and sha256 before confirming success', async () => {
    const jobId = `job-verify-ok-${Date.now()}`
    insertInProgressJob(jobId)
    const dir = join(localDir, String(projectId), jobId)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'backup.tar.gz'), 'hello world')
    const validSha256 = 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9'

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 11,
        file_name: 'backup.tar.gz',
        sha256: validSha256.toUpperCase(),
      })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('success')
    expect(res.body.sha256).toBe(validSha256)
    expect(res.body.failure_reason).toBeNull()

    const verifications = db
      .prepare(
        'SELECT status, file_size_on_target FROM backup_file_verifications WHERE backup_job_id = ?',
      )
      .all(jobId) as { status: string; file_size_on_target: number | null }[]
    expect(verifications).toHaveLength(1)
    expect(verifications[0]).toEqual({ status: 'success', file_size_on_target: 11 })
  })

  it('downgrades to failed and persists verification record when local file is missing', async () => {
    const jobId = `job-verify-missing-${Date.now()}`
    insertInProgressJob(jobId)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 11,
        file_name: 'missing.tar.gz',
        sha256: 'a'.repeat(64),
      })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('failed')
    expect(res.body.error_message).toBeTruthy()
    expect(res.body.failure_reason).toBe('verification_failed')

    const verifications = db
      .prepare(
        'SELECT status, error_message FROM backup_file_verifications WHERE backup_job_id = ?',
      )
      .all(jobId) as { status: string; error_message: string | null }[]
    expect(verifications).toHaveLength(1)
    expect(verifications[0].status).toBe('failed')
  })

  it('rejects status success when sha256 is invalid with 400', async () => {
    const jobId = `job-invalid-sha-${Date.now()}`
    insertInProgressJob(jobId)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 11,
        file_name: 'backup.tar.gz',
        sha256: 'not-a-valid-sha256',
      })

    expect(res.status).toBe(400)
  })

  it('downgrades to failed when local file size mismatches bytes_uploaded', async () => {
    const jobId = `job-verify-size-${Date.now()}`
    insertInProgressJob(jobId)
    const dir = join(localDir, String(projectId), jobId)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'backup.tar.gz'), 'hello world')

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 999,
        file_name: 'backup.tar.gz',
        sha256: 'a'.repeat(64),
      })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('failed')
    expect(res.body.error_message).toMatch(/size mismatch/i)
  })

  it('downgrades to failed when local file sha256 mismatches', async () => {
    const jobId = `job-verify-sha-mismatch-${Date.now()}`
    insertInProgressJob(jobId)
    const dir = join(localDir, String(projectId), jobId)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'backup.tar.gz'), 'hello world')

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 11,
        file_name: 'backup.tar.gz',
        sha256: '0'.repeat(64),
      })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('failed')
    expect(res.body.error_message).toMatch(/checksum mismatch/i)
  })

  it('transitions failed client report to failed without running verification', async () => {
    const jobId = `job-client-failed-${Date.now()}`
    insertInProgressJob(jobId)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'failed',
        error_message: 'pg_dump exited with code 1',
      })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('failed')
    expect(res.body.error_message).toBe('pg_dump exited with code 1')

    const verifications = db
      .prepare('SELECT id FROM backup_file_verifications WHERE backup_job_id = ?')
      .all(jobId)
    expect(verifications).toHaveLength(0)
  })

  it('returns 200 OK with existing job on identical retry of terminal success or failed job', async () => {
    // 1. Terminal success job
    const jobId = `job-idem-success-${Date.now()}`
    insertInProgressJob(jobId)
    const dir = join(localDir, String(projectId), jobId)
    mkdirSync(dir, { recursive: true })
    const content = 'idempotent-backup-content'
    writeFileSync(join(dir, 'backup.tar.gz'), content)
    const sha256 = createHash('sha256').update(content).digest('hex')

    const first = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: content.length,
        file_name: 'backup.tar.gz',
        sha256,
      })
    expect(first.status).toBe(200)
    expect(first.body.status).toBe('success')

    const retry = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: content.length,
        file_name: 'backup.tar.gz',
        sha256: sha256.toUpperCase(),
      })
    expect(retry.status).toBe(200)
    expect(retry.body).toEqual(first.body)

    // 2. Terminal failed job
    const failedJobId = `job-idem-failed-${Date.now()}`
    insertInProgressJob(failedJobId)
    const firstFailed = await request(app)
      .post(`/api/backup-jobs/${failedJobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'failed',
        error_message: 'pg_dump exited with code 1',
      })
    expect(firstFailed.status).toBe(200)
    expect(firstFailed.body.failure_reason).toBe('client_reported')

    const retryFailed = await request(app)
      .post(`/api/backup-jobs/${failedJobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'failed',
        error_message: 'pg_dump exited with code 1',
      })
    expect(retryFailed.status).toBe(200)
    expect(retryFailed.body).toEqual(firstFailed.body)
  })

  it('returns 409 Conflict without modifying persisted record on conflicting retry of terminal job', async () => {
    const jobId = `job-conflict-retry-${Date.now()}`
    insertInProgressJob(jobId)
    const dir = join(localDir, String(projectId), jobId)
    mkdirSync(dir, { recursive: true })
    const content = 'conflict-backup-content'
    writeFileSync(join(dir, 'backup.tar.gz'), content)
    const sha256 = createHash('sha256').update(content).digest('hex')

    const first = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: content.length,
        file_name: 'backup.tar.gz',
        sha256,
      })
    expect(first.status).toBe(200)

    const conflicts = [
      { status: 'failed', error_message: 'late failure' },
      { status: 'success', bytes_uploaded: content.length + 1, file_name: 'backup.tar.gz', sha256 },
      { status: 'success', bytes_uploaded: content.length, file_name: 'other.tar.gz', sha256 },
      {
        status: 'success',
        bytes_uploaded: content.length,
        file_name: 'backup.tar.gz',
        sha256: '0'.repeat(64),
      },
      {
        status: 'success',
        bytes_uploaded: content.length,
        file_name: 'backup.tar.gz',
        sha256,
        error_message: 'unexpected',
      },
    ]

    for (const payload of conflicts) {
      const res = await request(app)
        .post(`/api/backup-jobs/${jobId}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send(payload)
      expect(res.status).toBe(409)
    }

    const persisted = db.prepare('SELECT * FROM backup_jobs WHERE id = ?').get(jobId) as Record<
      string,
      unknown
    >
    expect(persisted.status).toBe('success')
    expect(persisted.bytes_uploaded).toBe(content.length)
    expect(persisted.file_name).toBe('backup.tar.gz')
    expect(persisted.sha256).toBe(sha256)
    expect(persisted.error_message).toBeNull()

    // Also reject any result on a rejected job with 409
    const rejectedJobId = `job-rejected-retry-${Date.now()}`
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, status, triggered_by, triggered_at, completed_at, error_message, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'rejected', 'manual', ?, ?, 'Cancelled by user', ?, ?)`,
    ).run(rejectedJobId, projectId, projectId, targetId, now, now, now, now)

    const resRejected = await request(app)
      .post(`/api/backup-jobs/${rejectedJobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ status: 'failed', error_message: 'Cancelled by user' })
    expect(resRejected.status).toBe(409)
  })

  it('allows status=failed on a triggered job and frees the project lock', async () => {
    const jobId = `job-triggered-fail-${Date.now()}`
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, status, triggered_by, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'triggered', 'manual', ?, ?, ?)`,
    ).run(jobId, projectId, projectId, targetId, now, now, now)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ status: 'failed', error_message: 'Aborted before starting' })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('failed')
    expect(res.body.error_message).toBe('Aborted before starting')
  })

  it('rejects status=success on a triggered job with 409 without running verification', async () => {
    const jobId = `job-triggered-success-${Date.now()}`
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, status, triggered_by, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'triggered', 'manual', ?, ?, ?)`,
    ).run(jobId, projectId, projectId, targetId, now, now, now)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 11,
        file_name: 'backup.tar.gz',
        sha256: 'a'.repeat(64),
      })

    expect(res.status).toBe(409)
    const verifications = db
      .prepare('SELECT id FROM backup_file_verifications WHERE backup_job_id = ?')
      .all(jobId)
    expect(verifications).toHaveLength(0)
  })

  it('rejects status=success with omitted, null, or empty file_name with 400 and leaves job in_progress', async () => {
    const jobId = `job-missing-filename-${Date.now()}`
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, status, triggered_by, triggered_at, started_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'in_progress', 'manual', ?, ?, ?, ?)`,
    ).run(jobId, projectId, projectId, targetId, now, now, now, now)

    for (const fileNameVariant of [undefined, null, '', '   ']) {
      const payload: Record<string, unknown> = {
        status: 'success',
        bytes_uploaded: 1024,
        sha256: 'a'.repeat(64),
      }
      if (fileNameVariant !== undefined) {
        payload.file_name = fileNameVariant
      }

      const res = await request(app)
        .post(`/api/backup-jobs/${jobId}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send(payload)

      expect(res.status).toBe(400)
    }

    const persisted = db.prepare('SELECT status FROM backup_jobs WHERE id = ?').get(jobId) as {
      status: string
    }
    expect(persisted.status).toBe('in_progress')

    const verifications = db
      .prepare('SELECT id FROM backup_file_verifications WHERE backup_job_id = ?')
      .all(jobId)
    expect(verifications).toHaveLength(0)
  })
})
