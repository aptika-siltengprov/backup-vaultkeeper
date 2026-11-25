import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { config } from '../../../config/index.js'
import { db } from '../../../db.js'
import { buildApp } from '../../../test-utils/build-app.js'
import { generateKey, hashKey } from '../../../utils/crypto.js'
import { encrypt } from '../../../utils/encryption.js'
import { sweepExpiredJobs, triggerProjectBackup } from '../index.js'

const mockSendBackupAlert = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const mockSendTrigger = vi.hoisted(() => vi.fn())

vi.mock('./backup-alert.service.js', () => ({
  sendBackupAlert: mockSendBackupAlert,
}))

vi.mock('../apps/trigger-sender.js', () => ({
  sendTrigger: mockSendTrigger,
}))

describe('Backup Alert lifecycle & trigger integration', () => {
  let app: Express
  let sessionCookie: string
  let projectId: number
  let projectKey: string
  let targetId: number
  let rawKey: string
  let tempDir: string

  beforeAll(async () => {
    app = await buildApp('full')
    const testEmail = `test-alert-lifecycle-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Alert Lifecycle User',
    })
    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .set('Origin', 'http://localhost:5173')
      .send({ email: testEmail, password: 'password123' })
    const rawCookie = signInRes.headers['set-cookie']?.[0]
    if (!rawCookie) {
      throw new Error('Failed to sign in for test')
    }
    sessionCookie = rawCookie.split(';')[0]

    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alert-verify-'))
    const now = new Date().toISOString()
    projectKey = `ALERT_${Date.now()}`

    const targetRes = db
      .prepare(
        `INSERT INTO storage_targets (name, type, local_path, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run('Alert Local Target', 'local', tempDir, now, now)
    targetId = Number(targetRes.lastInsertRowid)

    const projRes = db
      .prepare(
        `INSERT INTO projects (name, key, url, trigger_token_encrypted, default_storage_target_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'Alert Integration Proj',
        projectKey,
        'https://backup-client.example.com/trigger',
        encrypt('secret-trigger-token', config.betterAuthSecret),
        targetId,
        now,
        now,
      )
    projectId = Number(projRes.lastInsertRowid)

    rawKey = generateKey()
    db.prepare(
      `INSERT INTO backup_keys (project_id, label, key_prefix, key_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(projectId, 'Alert Key', rawKey.slice(0, 8), hashKey(rawKey), now)
  })

  afterAll(() => {
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  beforeEach(() => {
    vi.clearAllMocks()
    db.prepare('DELETE FROM backup_jobs WHERE project_id = ?').run(projectId)
  })

  it('emits backup_job_failed when POST /api/backup-jobs/:id/result reports status=failed (client_reported)', async () => {
    const now = new Date().toISOString()
    const jobId = `job-client-fail-${Date.now()}`
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, app_id, storage_target_id, triggered_by, status, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'manual', 'in_progress', ?, ?, ?, ?, ?)`,
    ).run(
      jobId,
      projectId,
      projectId,
      targetId,
      now,
      now,
      new Date(Date.now() + 60_000).toISOString(),
      now,
      now,
    )

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${rawKey}`)
      .send({ status: 'failed', error_message: 'pg_dump failed' })

    expect(res.status).toBe(200)
    expect(mockSendBackupAlert).toHaveBeenCalledTimes(1)
    expect(mockSendBackupAlert.mock.calls[0][0]).toMatchObject({
      event: 'backup_job_failed',
      project: { id: projectId, name: 'Alert Integration Proj', key: projectKey },
      job: {
        id: jobId,
        status: 'failed',
        failureReason: 'client_reported',
        triggerSource: 'manual',
        errorMessage: 'pg_dump failed',
      },
    })
  })

  it('emits backup_job_failed when POST /api/backup-jobs/:id/result fails verification (verification_failed)', async () => {
    const now = new Date().toISOString()
    const jobId = `job-verify-fail-${Date.now()}`
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, app_id, storage_target_id, triggered_by, status, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'scheduled', 'in_progress', ?, ?, ?, ?, ?)`,
    ).run(
      jobId,
      projectId,
      projectId,
      targetId,
      now,
      now,
      new Date(Date.now() + 60_000).toISOString(),
      now,
      now,
    )

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${rawKey}`)
      .send({
        status: 'success',
        file_name: 'missing.tar.gz',
        bytes_uploaded: 123,
        sha256: 'a'.repeat(64),
      })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('failed')
    expect(mockSendBackupAlert).toHaveBeenCalledTimes(1)
    expect(mockSendBackupAlert.mock.calls[0][0]).toMatchObject({
      event: 'backup_job_failed',
      project: { id: projectId, key: projectKey },
      job: {
        id: jobId,
        failureReason: 'verification_failed',
        triggerSource: 'scheduled',
      },
    })
  })

  it('does not emit alert when operator cancels a job via POST /api/backup-jobs/:id/cancel', async () => {
    const now = new Date().toISOString()
    const jobId = `job-cancel-${Date.now()}`
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, app_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'manual', 'triggered', ?, ?, ?)`,
    ).run(jobId, projectId, projectId, targetId, now, now, now)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/cancel?app_id=${projectId}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('rejected')
    expect(res.body.failure_reason).toBe('cancelled')
    expect(mockSendBackupAlert).not.toHaveBeenCalled()
  })

  it('emits backup_job_failed on API-triggered sweepExpiredJobs for startup_timeout and lease_expired', () => {
    const expiredAt = new Date(Date.now() - 120_000).toISOString()
    const jobStartup = `job-startup-${Date.now()}`
    const jobLease = `job-lease-${Date.now()}`

    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, app_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'scheduled', 'triggered', ?, ?, ?)`,
    ).run(jobStartup, projectId, projectId, targetId, expiredAt, expiredAt, expiredAt)

    expect(sweepExpiredJobs(projectId)).toBe(1)

    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, app_id, storage_target_id, triggered_by, status, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'manual', 'in_progress', ?, ?, ?, ?, ?)`,
    ).run(
      jobLease,
      projectId,
      projectId,
      targetId,
      expiredAt,
      expiredAt,
      expiredAt,
      expiredAt,
      expiredAt,
    )

    expect(sweepExpiredJobs(projectId)).toBe(1)
    expect(mockSendBackupAlert).toHaveBeenCalledTimes(2)
    const reasons = mockSendBackupAlert.mock.calls.map((c) => c[0].job.failureReason).sort()
    expect(reasons).toEqual(['lease_expired', 'startup_timeout'])
  })

  it('emits scheduled_trigger_rejected only for scheduled trigger_rejected and suppresses manual or concurrency_conflict', async () => {
    mockSendTrigger.mockResolvedValue({ success: false, status: 503, error: 'Service unavailable' })

    const scheduledJob = await triggerProjectBackup(projectId, { mode: 'scheduled' })
    expect(scheduledJob.status).toBe('rejected')
    expect(scheduledJob.failure_reason).toBe('trigger_rejected')
    expect(mockSendBackupAlert).toHaveBeenCalledTimes(1)
    expect(mockSendBackupAlert.mock.calls[0][0]).toMatchObject({
      event: 'scheduled_trigger_rejected',
      project: { id: projectId, key: projectKey },
      job: { failureReason: 'trigger_rejected', triggerSource: 'scheduled' },
    })

    vi.clearAllMocks()
    await triggerProjectBackup(projectId, { mode: 'manual' })
    expect(mockSendBackupAlert).not.toHaveBeenCalled()

    vi.clearAllMocks()
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, app_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'manual', 'triggered', ?, ?, ?)`,
    ).run(`job-active-${Date.now()}`, projectId, projectId, targetId, now, now, now)

    const conflictJob = await triggerProjectBackup(projectId, { mode: 'scheduled' })
    expect(conflictJob.status).toBe('rejected')
    expect(conflictJob.failure_reason).toBe('concurrency_conflict')
    expect(mockSendBackupAlert).not.toHaveBeenCalled()
  })

  it('clears overdue alert state without emitting recovery webhook when a job completes with success', async () => {
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_alert_state (project_id, alert_type, last_sent_at)
       VALUES (?, 'overdue', ?)
       ON CONFLICT(project_id, alert_type) DO UPDATE SET last_sent_at = excluded.last_sent_at`,
    ).run(projectId, now)

    const jobId = `job-success-clear-${Date.now()}`
    const jobDir = path.join(tempDir, String(projectId), jobId)
    fs.mkdirSync(jobDir, { recursive: true })
    const content = Buffer.from('valid backup archive content')
    const sha256 = crypto.createHash('sha256').update(content).digest('hex')
    fs.writeFileSync(path.join(jobDir, 'backup.tar.gz'), content)

    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, app_id, storage_target_id, triggered_by, status, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'scheduled', 'in_progress', ?, ?, ?, ?, ?)`,
    ).run(
      jobId,
      projectId,
      projectId,
      targetId,
      now,
      now,
      new Date(Date.now() + 60_000).toISOString(),
      now,
      now,
    )

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${rawKey}`)
      .send({
        status: 'success',
        file_name: 'backup.tar.gz',
        bytes_uploaded: content.length,
        duration_seconds: 5,
        sha256,
      })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('success')
    expect(mockSendBackupAlert).not.toHaveBeenCalled()

    const stateRow = db
      .prepare('SELECT * FROM backup_alert_state WHERE project_id = ? AND alert_type = ?')
      .get(projectId, 'overdue')
    expect(stateRow).toBeUndefined()
  })
})
