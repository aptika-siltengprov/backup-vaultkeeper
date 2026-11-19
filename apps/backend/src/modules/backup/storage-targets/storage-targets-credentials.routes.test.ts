import { describe, it, expect, beforeEach } from 'vitest'
import request from 'supertest'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'
import { createStorageTarget } from './storage-targets.store.js'

const app = await buildApp()

describe('GET /api/storage-targets/:id/credentials', () => {
  let projectId: number
  let otherProjectId: number
  let backupKey: string
  let s3TargetId: number
  let localTargetId: number
  let inactiveTargetId: number

  beforeEach(() => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const now = new Date().toISOString()
    const p1 = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`Proj A ${suffix}`, `PA-${suffix}`, now, now)
    projectId = Number(p1.lastInsertRowid)

    const p2 = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`Proj B ${suffix}`, `PB-${suffix}`, now, now)
    otherProjectId = Number(p2.lastInsertRowid)

    const keyRes = createBackupKey(projectId, 'test-key')
    backupKey = keyRes.key

    const s3Target = createStorageTarget({
      name: `s3-${suffix}`,
      type: 's3',
      status: 'active',
      s3_endpoint: 'https://s3.example.com',
      s3_region: 'us-east-1',
      s3_bucket: 'backups',
      s3_access_key: 'AKIA_TEST',
      s3_secret_key: 'SECRET_TEST',
    })
    s3TargetId = s3Target.id

    const localTarget = createStorageTarget({
      name: `local-${suffix}`,
      type: 'local',
      status: 'active',
      local_path: '/tmp/backups',
    })
    localTargetId = localTarget.id

    const inactiveTarget = createStorageTarget({
      name: `inactive-${suffix}`,
      type: 's3',
      status: 'inactive',
      s3_endpoint: 'https://s3.example.com',
      s3_region: 'us-east-1',
      s3_bucket: 'backups',
      s3_access_key: 'AKIA_TEST',
      s3_secret_key: 'SECRET_TEST',
    })
    inactiveTargetId = inactiveTarget.id
  })

  function insertJob(opts: {
    id: string
    projectId: number
    targetId: number
    status: string
  }): void {
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, status, triggered_by, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'manual', ?, ?, ?)`,
    ).run(opts.id, opts.projectId, opts.projectId, opts.targetId, opts.status, now, now, now)
  }

  it('rejects omitted job_id with 400', async () => {
    const res = await request(app)
      .get(`/api/storage-targets/${s3TargetId}/credentials`)
      .set('Authorization', `Bearer ${backupKey}`)

    expect(res.status).toBe(400)
  })

  it('rejects cross-Project job with 403', async () => {
    const jobId = `job-cross-${Date.now()}`
    insertJob({ id: jobId, projectId: otherProjectId, targetId: s3TargetId, status: 'triggered' })

    const res = await request(app)
      .get(`/api/storage-targets/${s3TargetId}/credentials?job_id=${jobId}`)
      .set('Authorization', `Bearer ${backupKey}`)

    expect(res.status).toBe(403)
  })

  it('rejects terminal job with 400', async () => {
    const jobId = `job-term-${Date.now()}`
    insertJob({ id: jobId, projectId, targetId: s3TargetId, status: 'success' })

    const res = await request(app)
      .get(`/api/storage-targets/${s3TargetId}/credentials?job_id=${jobId}`)
      .set('Authorization', `Bearer ${backupKey}`)

    expect(res.status).toBe(400)
  })

  it('rejects mismatched storage_target_id with 400', async () => {
    const jobId = `job-mismatch-${Date.now()}`
    insertJob({ id: jobId, projectId, targetId: localTargetId, status: 'triggered' })

    const res = await request(app)
      .get(`/api/storage-targets/${s3TargetId}/credentials?job_id=${jobId}`)
      .set('Authorization', `Bearer ${backupKey}`)

    expect(res.status).toBe(400)
  })

  it('rejects inactive target with 403', async () => {
    const jobInactive = `job-inactive-${Date.now()}`
    insertJob({ id: jobInactive, projectId, targetId: inactiveTargetId, status: 'triggered' })

    const resInactive = await request(app)
      .get(`/api/storage-targets/${inactiveTargetId}/credentials?job_id=${jobInactive}`)
      .set('Authorization', `Bearer ${backupKey}`)
    expect(resInactive.status).toBe(403)
  })

  it('rejects non-s3 target with 400', async () => {
    const jobLocal = `job-local-${Date.now()}`
    insertJob({ id: jobLocal, projectId, targetId: localTargetId, status: 'triggered' })

    const resLocal = await request(app)
      .get(`/api/storage-targets/${localTargetId}/credentials?job_id=${jobLocal}`)
      .set('Authorization', `Bearer ${backupKey}`)
    expect(resLocal.status).toBe(400)
    expect(JSON.stringify(resLocal.body)).not.toContain('/tmp/local')
    expect(JSON.stringify(resLocal.body)).toContain('/upload')
  })

  it('transitions triggered job to in_progress with lease and returns s3 credentials', async () => {
    const jobId = `job-ok-${Date.now()}`
    insertJob({ id: jobId, projectId, targetId: s3TargetId, status: 'triggered' })

    const res = await request(app)
      .get(`/api/storage-targets/${s3TargetId}/credentials?job_id=${jobId}`)
      .set('Authorization', `Bearer ${backupKey}`)

    expect(res.status).toBe(200)
    expect(res.body.s3_access_key).toBe('AKIA_TEST')
    expect(res.body.s3_secret_key).toBe('SECRET_TEST')

    const jobRow = db
      .prepare('SELECT status, lease_expires_at, started_at FROM backup_jobs WHERE id = ?')
      .get(jobId) as { status: string; lease_expires_at: string | null; started_at: string | null }
    expect(jobRow.status).toBe('in_progress')
    expect(jobRow.lease_expires_at).not.toBeNull()
    expect(jobRow.started_at).not.toBeNull()
  })

  it('sweeps and rejects expired triggered job when transitioning to in_progress', async () => {
    const jobId = `job-expired-${Date.now()}`
    const staleTriggeredAt = new Date(Date.now() - 60_000).toISOString()
    db.prepare(
      "UPDATE backup_jobs SET status = 'failed', updated_at = ? WHERE project_id = ? AND status IN ('triggered', 'in_progress')",
    ).run(staleTriggeredAt, projectId)
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, status, triggered_by, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, 'triggered', 'manual', ?, ?, ?)`,
    ).run(jobId, projectId, s3TargetId, staleTriggeredAt, staleTriggeredAt, staleTriggeredAt)

    const res = await request(app)
      .get(`/api/storage-targets/${s3TargetId}/credentials?job_id=${jobId}`)
      .set('Authorization', `Bearer ${backupKey}`)

    expect(res.status).toBe(400)
    const jobRow = db
      .prepare('SELECT status, error_message FROM backup_jobs WHERE id = ?')
      .get(jobId) as {
      status: string
      error_message: string | null
    }
    expect(jobRow.status).toBe('failed')
    expect(jobRow.error_message).toBe('Job timed out')
  })
})
