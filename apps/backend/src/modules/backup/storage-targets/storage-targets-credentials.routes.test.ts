import { describe, it, expect, beforeEach } from 'vitest'
import request from 'supertest'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'
import { createStorageTarget } from './storage-targets.store.js'

const app = await buildApp()

describe('GET /api/storage-targets/:id/credentials (retired)', () => {
  let backupKey: string
  let s3TargetId: number

  beforeEach(() => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const now = new Date().toISOString()
    const p1 = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`Proj A ${suffix}`, `PA-${suffix}`, now, now)
    const projectId = Number(p1.lastInsertRowid)

    backupKey = createBackupKey(projectId, 'Key A').key

    s3TargetId = createStorageTarget({
      name: `S3 ${suffix}`,
      type: 's3',
      status: 'active',
      s3_bucket: 'my-bucket',
      s3_region: 'us-east-1',
      s3_endpoint: 'https://s3.example.com',
      s3_access_key: 'AKIAEXAMPLE',
      s3_secret_key: 'super-secret-key',
      s3_path: 'backups',
    }).id
  })

  it('returns 410 Gone with migration guidance to upload-url and upload', async () => {
    const res = await request(app)
      .get(`/api/storage-targets/${s3TargetId}/credentials`)
      .set('Authorization', `Bearer ${backupKey}`)

    expect(res.status).toBe(410)
    expect(res.body.error).toBe('Gone')
    expect(res.body.message).toContain('POST /api/backup-jobs/:id/upload-url')
    expect(res.body.message).toContain('PUT /api/backup-jobs/:id/upload')
  })

  it('still requires backup key authentication', async () => {
    const res = await request(app).get(`/api/storage-targets/${s3TargetId}/credentials`)
    expect(res.status).toBe(401)
  })
})
