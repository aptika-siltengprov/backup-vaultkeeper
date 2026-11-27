import { describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { db } from '../../../db.js'
import { buildApp } from '../../../test-utils/build-app.js'
import { generateKey, hashKey } from '../../../utils/crypto.js'

describe('Backup Job lease, heartbeat, and sweeper', () => {
  let app: Express
  let projectId: number
  let targetId: number
  let rawKey: string

  beforeAll(async () => {
    app = await buildApp('full')
    const now = new Date().toISOString()

    const projRes = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('Lease Test Proj', 'LTP', now, now)
    projectId = Number(projRes.lastInsertRowid)

    const targetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run('Lease Target', 'local', now, now)
    targetId = Number(targetRes.lastInsertRowid)

    rawKey = generateKey()
    db.prepare(
      `INSERT INTO backup_keys (project_id, label, key_prefix, key_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(projectId, 'Lease Key', rawKey.slice(0, 8), hashKey(rawKey), now)
  })

  it('POST /api/backup-jobs/:id/heartbeat extends lease of in_progress job and caps at max runtime', async () => {
    const jobId = 'job-heartbeat-1'
    const now = Date.now()
    const startedAt = new Date(now - 23 * 60 * 60 * 1000 - 50 * 60 * 1000).toISOString() // 23h50m ago
    const initialLease = new Date(now + 5 * 60 * 1000).toISOString() // 5m from now
    const nowIso = new Date(now).toISOString()

    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, 'manual', 'in_progress', ?, ?, ?, ?, ?)`,
    ).run(jobId, projectId, targetId, startedAt, startedAt, initialLease, nowIso, nowIso)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/heartbeat`)
      .set('Authorization', `Bearer ${rawKey}`)

    expect(res.status).toBe(200)
    const maxCapMs = new Date(startedAt).getTime() + 24 * 60 * 60 * 1000
    const returnedLeaseMs = new Date(res.body.lease_expires_at).getTime()
    expect(returnedLeaseMs).toBeGreaterThan(new Date(initialLease).getTime())
    expect(returnedLeaseMs).toBeLessThanOrEqual(maxCapMs)
    db.prepare('DELETE FROM backup_jobs WHERE id = ?').run(jobId)
  })

  it('POST /api/backup-jobs/:id/heartbeat transitions triggered job within 30s window to in_progress with initial lease', async () => {
    const jobId = 'job-heartbeat-triggered-1'
    const nowIso = new Date().toISOString()

    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, 'manual', 'triggered', ?, ?, ?)`,
    ).run(jobId, projectId, targetId, nowIso, nowIso, nowIso)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/heartbeat`)
      .set('Authorization', `Bearer ${rawKey}`)

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('in_progress')
    expect(res.body.started_at).toEqual(expect.any(String))
    expect(res.body.lease_expires_at).toEqual(expect.any(String))
    db.prepare('DELETE FROM backup_jobs WHERE id = ?').run(jobId)
  })

  it('POST /api/backup-jobs/:id/heartbeat returns 409 when triggered job has exceeded 30s startup window', async () => {
    const jobId = 'job-heartbeat-triggered-expired-1'
    const expiredTriggeredAt = new Date(Date.now() - 35_000).toISOString()

    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, 'manual', 'triggered', ?, ?, ?)`,
    ).run(jobId, projectId, targetId, expiredTriggeredAt, expiredTriggeredAt, expiredTriggeredAt)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/heartbeat`)
      .set('Authorization', `Bearer ${rawKey}`)

    expect(res.status).toBe(409)

    const row = db
      .prepare('SELECT status, error_message, failure_reason FROM backup_jobs WHERE id = ?')
      .get(jobId) as { status: string; error_message: string; failure_reason: string | null }
    expect(row.status).toBe('failed')
    expect(row.error_message).toBe('Job timed out')
    expect(row.failure_reason).toBe('startup_timeout')
    db.prepare('DELETE FROM backup_jobs WHERE id = ?').run(jobId)
  })

  it('POST /api/backup-jobs/:id/result returns 409 on expired or failed job and keeps failed terminal', async () => {
    const jobId = 'job-late-result-1'
    const now = Date.now()
    const startedAt = new Date(now - 60 * 60 * 1000).toISOString()
    const expiredLease = new Date(now - 5 * 60 * 1000).toISOString()
    const nowIso = new Date(now).toISOString()

    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, 'manual', 'in_progress', ?, ?, ?, ?, ?)`,
    ).run(jobId, projectId, targetId, startedAt, startedAt, expiredLease, nowIso, nowIso)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${rawKey}`)
      .send({
        status: 'failed',
        error_message: 'late',
        duration_seconds: 10,
      })

    expect(res.status).toBe(409)

    const row = db.prepare('SELECT status FROM backup_jobs WHERE id = ?').get(jobId) as {
      status: string
    }
    expect(row.status).toBe('failed')
  })

  it('lazy active-job check expires stalled in_progress job and unblocks subsequent backups', async () => {
    const { hasActiveJob } = await import('./backup-jobs-lifecycle.service.js')
    const jobId = 'job-crashed-1'
    const now = Date.now()
    const startedAt = new Date(now - 60 * 60 * 1000).toISOString()
    const expiredLease = new Date(now - 1000).toISOString()
    const nowIso = new Date(now).toISOString()

    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, 'manual', 'in_progress', ?, ?, ?, ?, ?)`,
    ).run(jobId, projectId, targetId, startedAt, startedAt, expiredLease, nowIso, nowIso)

    expect(hasActiveJob(projectId)).toBe(false)

    const row = db
      .prepare('SELECT status, error_message, failure_reason FROM backup_jobs WHERE id = ?')
      .get(jobId) as { status: string; error_message: string; failure_reason: string | null }
    expect(row.status).toBe('failed')
    expect(row.error_message).toBe('Job lease expired')
    expect(row.failure_reason).toBe('lease_expired')
  })
})
