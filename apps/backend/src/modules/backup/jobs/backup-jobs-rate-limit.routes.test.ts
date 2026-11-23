import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { db } from '../../../db.js'
import { buildApp } from '../../../test-utils/build-app.js'
import { generateKey, hashKey } from '../../../utils/crypto.js'

describe('Backup-client rate limiting', () => {
  const savedEnv: Record<string, string | undefined> = {}
  const createdProjectIds: number[] = []
  let targetId: number

  function setEnv(vars: Record<string, string>) {
    for (const [key, value] of Object.entries(vars)) {
      if (!(key in savedEnv)) {
        savedEnv[key] = process.env[key]
      }
      process.env[key] = value
    }
  }

  function createProjectWithKey(
    name: string,
    keyCode: string,
  ): { projectId: number; rawKey: string } {
    const now = new Date().toISOString()
    if (!targetId) {
      const targetRes = db
        .prepare(
          'INSERT INTO storage_targets (name, type, created_at, updated_at) VALUES (?, ?, ?, ?)',
        )
        .run('RateLimit Target', 'local', now, now)
      targetId = Number(targetRes.lastInsertRowid)
    }

    const projRes = db
      .prepare(
        'INSERT INTO projects (name, key, default_storage_target_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(name, keyCode, targetId, now, now)
    const projectId = Number(projRes.lastInsertRowid)
    createdProjectIds.push(projectId)

    const rawKey = generateKey()
    db.prepare(
      `INSERT INTO backup_keys (project_id, label, key_prefix, key_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(projectId, `${keyCode} Key`, rawKey.slice(0, 8), hashKey(rawKey), now)

    return { projectId, rawKey }
  }

  beforeEach(() => {
    setEnv({
      RATE_LIMIT_WINDOW_MS: '60000',
      RATE_LIMIT_MAX_REQUESTS: '2',
      AUTH_RATE_LIMIT_WINDOW_MS: '60000',
      AUTH_RATE_LIMIT_MAX_REQUESTS: '2',
      BACKUP_CLIENT_RATE_LIMIT_WINDOW_MS: '60000',
      BACKUP_CLIENT_RATE_LIMIT_MAX_REQUESTS: '3',
    })
  })

  afterEach(() => {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
    for (const projectId of createdProjectIds.splice(0)) {
      db.prepare('DELETE FROM backup_jobs WHERE project_id = ?').run(projectId)
      db.prepare('DELETE FROM backup_keys WHERE project_id = ?').run(projectId)
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    }
    if (targetId) {
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      targetId = 0
    }
  })

  it('isolates authenticated Backup Key requests per Project and skips the global browser IP limiter', async () => {
    const app = await buildApp('full')
    const projA = createProjectWithKey('RateLimit Proj A', 'RLA')
    const projB = createProjectWithKey('RateLimit Proj B', 'RLB')

    // Project A makes 3 requests (exceeds global limit of 2, hits per-project limit of 3)
    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .get('/api/backup-jobs/active')
        .set('Authorization', `Bearer ${projA.rawKey}`)
      expect(res.status).toBe(204)
    }

    // 4th request for Project A hits per-project 429
    const throttledA = await request(app)
      .get('/api/backup-jobs/active')
      .set('Authorization', `Bearer ${projA.rawKey}`)
    expect(throttledA.status).toBe(429)

    // Project B from the same IP still has its own independent bucket
    const resB = await request(app)
      .get('/api/backup-jobs/active')
      .set('Authorization', `Bearer ${projB.rawKey}`)
    expect(resB.status).toBe(204)
  })

  it('rate-limits failed/missing Backup Key requests by IP without counting valid requests', async () => {
    const app = await buildApp('full')
    const proj = createProjectWithKey('RateLimit Auth Proj', 'RLC')

    // Valid requests should not consume the pre-auth failure bucket
    for (let i = 0; i < 2; i++) {
      const ok = await request(app)
        .get('/api/backup-jobs/active')
        .set('Authorization', `Bearer ${proj.rawKey}`)
      expect(ok.status).toBe(204)
    }

    // First 2 invalid/missing key attempts return 401
    const fail1 = await request(app).get('/api/backup-jobs/active')
    expect(fail1.status).toBe(401)

    const fail2 = await request(app)
      .get('/api/backup-jobs/active')
      .set('Authorization', 'Bearer invalid-key')
    expect(fail2.status).toBe(401)

    // 3rd invalid attempt hits the pre-auth IP limit (429)
    const fail3 = await request(app).get('/api/backup-jobs/active')
    expect(fail3.status).toBe(429)
  })

  it('keeps operator browser routes under /api/backup-jobs governed by the global IP limiter', async () => {
    const app = await buildApp('full')
    const proj = createProjectWithKey('RateLimit Browser Proj', 'RLD')

    // Global IP limit is 2; browser route /api/backup-jobs?app_id=... counts toward it
    const r1 = await request(app).get(`/api/backup-jobs?app_id=${proj.projectId}`)
    expect(r1.status).toBe(401)

    const r2 = await request(app).get(`/api/backup-jobs?app_id=${proj.projectId}`)
    expect(r2.status).toBe(401)

    const r3 = await request(app).get(`/api/backup-jobs?app_id=${proj.projectId}`)
    expect(r3.status).toBe(429)
  })
})
