import { describe, it, expect, beforeAll, afterEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { db } from '../../../db.js'
import { buildApp } from '../../../test-utils/build-app.js'
import { generateKey, hashKey } from '../../../utils/crypto.js'

describe('POST /api/backup-jobs/start and retired /report', () => {
  let app: Express
  let projectId: number
  let targetId: number
  let rawKey: string

  beforeAll(async () => {
    app = await buildApp('full')
    const now = new Date().toISOString()

    const targetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run('Start Target', 'local', now, now)
    targetId = Number(targetRes.lastInsertRowid)

    const projRes = db
      .prepare(
        'INSERT INTO projects (name, key, default_storage_target_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('Start Test Proj', 'STP', targetId, now, now)
    projectId = Number(projRes.lastInsertRowid)

    rawKey = generateKey()
    db.prepare(
      `INSERT INTO backup_keys (project_id, label, key_prefix, key_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(projectId, 'Start Key', rawKey.slice(0, 8), hashKey(rawKey), now)
  })

  afterEach(() => {
    db.prepare('DELETE FROM backup_jobs WHERE project_id = ?').run(projectId)
  })

  it('POST /api/backup-jobs/start creates an in_progress job with initial lease and returns job_id, storage_target_id, path_prefix', async () => {
    const res = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({ storage_target_id: targetId })

    expect(res.status).toBe(201)
    expect(res.body.job_id).toEqual(expect.any(String))
    expect(res.body.storage_target_id).toBe(targetId)
    expect(res.body.path_prefix).toBe(`${projectId}/${res.body.job_id}/`)

    const job = db.prepare('SELECT * FROM backup_jobs WHERE id = ?').get(res.body.job_id) as {
      id: string
      project_id: number
      storage_target_id: number
      status: string
      triggered_by: string
      lease_expires_at: string | null
    }
    expect(job).toBeDefined()
    expect(job.project_id).toBe(projectId)
    expect(job.storage_target_id).toBe(targetId)
    expect(job.status).toBe('in_progress')
    expect(job.triggered_by).toBe('self')
    expect(job.lease_expires_at).not.toBeNull()
  })

  it('POST /api/backup-jobs/start falls back to project default_storage_target_id when omitted', async () => {
    const res = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({})

    expect(res.status).toBe(201)
    expect(res.body.storage_target_id).toBe(targetId)
    expect(res.body.path_prefix).toBe(`${projectId}/${res.body.job_id}/`)
  })

  it('POST /api/backup-jobs/start returns 409 Conflict when project already has an active job', async () => {
    const first = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({})
    expect(first.status).toBe(201)

    const second = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({})
    expect(second.status).toBe(409)
  })

  it('POST /api/backup-jobs/start returns 4xx for archived project, inactive/missing target, disabled sftp target, or unconfigured default target', async () => {
    const now = new Date().toISOString()

    // 1. Archived project
    const archProj = db
      .prepare(
        'INSERT INTO projects (name, key, default_storage_target_id, archived_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run('Archived Start Proj', 'ASP', targetId, now, now, now)
    const archProjId = Number(archProj.lastInsertRowid)
    const archKey = generateKey()
    db.prepare(
      'INSERT INTO backup_keys (project_id, label, key_prefix, key_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run(archProjId, 'Arch Key', archKey.slice(0, 8), hashKey(archKey), now)

    const archRes = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${archKey}`)
      .send({})
    expect(archRes.status).toBeGreaterThanOrEqual(400)
    expect(archRes.status).toBeLessThan(500)

    // 2. Unconfigured default target
    const noDefProj = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('No Default Proj', 'NDP', now, now)
    const noDefProjId = Number(noDefProj.lastInsertRowid)
    const noDefKey = generateKey()
    db.prepare(
      'INSERT INTO backup_keys (project_id, label, key_prefix, key_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run(noDefProjId, 'NoDef Key', noDefKey.slice(0, 8), hashKey(noDefKey), now)

    const noDefRes = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${noDefKey}`)
      .send({})
    expect(noDefRes.status).toBeGreaterThanOrEqual(400)
    expect(noDefRes.status).toBeLessThan(500)

    // 3. Inactive target
    const inactiveTarget = db
      .prepare(
        "INSERT INTO storage_targets (name, type, status, created_at, updated_at) VALUES (?, ?, 'inactive', ?, ?)",
      )
      .run('Inactive Target', 'local', now, now)
    const inactiveRes = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({ storage_target_id: Number(inactiveTarget.lastInsertRowid) })
    expect(inactiveRes.status).toBeGreaterThanOrEqual(400)
    expect(inactiveRes.status).toBeLessThan(500)

    // 4. Disabled sftp target
    const sftpTarget = db
      .prepare(
        "INSERT INTO storage_targets (name, type, status, created_at, updated_at) VALUES (?, 'sftp', 'active', ?, ?)",
      )
      .run('SFTP Target', now, now)
    const sftpRes = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({ storage_target_id: Number(sftpTarget.lastInsertRowid) })
    expect(sftpRes.status).toBeGreaterThanOrEqual(400)
    expect(sftpRes.status).toBeLessThan(500)
  })

  it('POST /api/backup-jobs/report returns 410 Gone directing callers to /start and /:id/result', async () => {
    const res = await request(app)
      .post('/api/backup-jobs/report')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({ storage_target_id: targetId, status: 'success' })

    expect(res.status).toBe(410)
    expect(JSON.stringify(res.body)).toContain('/api/backup-jobs/start')
    expect(JSON.stringify(res.body)).toContain('/api/backup-jobs/:id/result')
  })

  it('allows a new /start after an expired in_progress job is swept by lease expiry', async () => {
    const first = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({})
    expect(first.status).toBe(201)

    // Simulate lease expiry in the past
    const pastIso = new Date(Date.now() - 60_000).toISOString()
    db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(
      pastIso,
      first.body.job_id,
    )

    const { sweepExpiredJobs } = await import('./backup-jobs-lease.store.js')
    const swept = sweepExpiredJobs(projectId)
    expect(swept).toBeGreaterThanOrEqual(1)

    const second = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({})
    expect(second.status).toBe(201)
    expect(second.body.job_id).not.toBe(first.body.job_id)
  })

  it('partial unique index enforces at most one active (triggered or in_progress) job per project', () => {
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, 'self', 'in_progress', ?, ?, ?)`,
    ).run('idx-test-1', projectId, targetId, now, now, now)

    expect(() => {
      db.prepare(
        `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
         VALUES (?, ?, ?, 'manual', 'triggered', ?, ?, ?)`,
      ).run('idx-test-2', projectId, targetId, now, now, now)
    }).toThrow(/UNIQUE constraint failed/)
  })
})
