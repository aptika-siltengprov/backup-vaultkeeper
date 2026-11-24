import { describe, it, expect, beforeEach } from 'vitest'
import request from 'supertest'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'
import { createStorageTarget } from '../storage-targets/storage-targets.store.js'
import { createJob, getJobById } from './backup-jobs.store.js'

const app = await buildApp()

describe('POST /api/backup-jobs/:id/upload-url', () => {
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

    localTargetId = createStorageTarget({
      name: `Local ${suffix}`,
      type: 'local',
      status: 'active',
      local_path: '/tmp/backups',
    }).id

    inactiveTargetId = createStorageTarget({
      name: `Inactive S3 ${suffix}`,
      type: 's3',
      status: 'inactive',
      s3_bucket: 'my-bucket',
      s3_region: 'us-east-1',
      s3_endpoint: 'https://s3.example.com',
      s3_access_key: 'AKIAEXAMPLE',
      s3_secret_key: 'super-secret-key',
      s3_path: 'backups',
    }).id
  })

  it('transitions triggered job to in_progress with lease and returns a scoped SigV4 presigned PUT URL', async () => {
    const job = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })

    const res = await request(app)
      .post(`/api/backup-jobs/${job.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'archive.tar.gz' })

    expect(res.status).toBe(200)
    expect(res.body.method).toBe('PUT')
    expect(res.body.file_path).toBe(`${projectId}/${job.id}/archive.tar.gz`)
    expect(res.body.required_headers).toEqual({})
    expect(typeof res.body.expires_at).toBe('string')

    const parsed = new URL(res.body.upload_url)
    expect(parsed.pathname).toContain(`/my-bucket/backups/${projectId}/${job.id}/archive.tar.gz`)
    expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256')
    const expiresParam = Number(parsed.searchParams.get('X-Amz-Expires'))
    expect(expiresParam).toBeGreaterThan(0)
    expect(expiresParam).toBeLessThanOrEqual(900)

    const updated = getJobById(job.id) as
      { status: string; lease_expires_at?: string | null } | undefined
    expect(updated?.status).toBe('in_progress')
    expect(updated?.lease_expires_at).toBeTruthy()
  })

  it('allows re-issuance while job remains in_progress and caps TTL at remaining lease seconds', async () => {
    const shortLease = new Date(Date.now() + 120 * 1000).toISOString()
    const job = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'in_progress',
      triggered_by: 'manual',
    })
    db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(shortLease, job.id)

    const res = await request(app)
      .post(`/api/backup-jobs/${job.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'retry.tar.gz' })

    expect(res.status).toBe(200)
    const parsed = new URL(res.body.upload_url)
    const expiresParam = Number(parsed.searchParams.get('X-Amz-Expires'))
    expect(expiresParam).toBeGreaterThan(0)
    expect(expiresParam).toBeLessThanOrEqual(120)
  })

  it('binds optional content_type, content_length, and sha256 into signed request and required_headers', async () => {
    const job = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })
    const sha256Hex = 'a'.repeat(64)
    const expectedBase64 = Buffer.from(sha256Hex, 'hex').toString('base64')

    const res = await request(app)
      .post(`/api/backup-jobs/${job.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        file_name: 'bound.tar.gz',
        content_type: 'application/gzip',
        content_length: 1024,
        sha256: sha256Hex,
      })

    expect(res.status).toBe(200)
    expect(res.body.required_headers).toEqual({
      'Content-Type': 'application/gzip',
      'Content-Length': '1024',
      'x-amz-checksum-sha256': expectedBase64,
    })
    const parsed = new URL(res.body.upload_url)
    const signedHeaders = parsed.searchParams.get('X-Amz-SignedHeaders')
    expect(signedHeaders).toContain('content-length')
    expect(parsed.searchParams.get('x-amz-checksum-sha256')).toBe(expectedBase64)
  })

  it('rejects traversal file_name and invalid sha256 with 400', async () => {
    const job = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })

    const badName = await request(app)
      .post(`/api/backup-jobs/${job.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: '../evil.tar.gz' })
    expect(badName.status).toBe(400)

    const badSha = await request(app)
      .post(`/api/backup-jobs/${job.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'ok.tar.gz', sha256: 'not-hex' })
    expect(badSha.status).toBe(400)
  })

  it('rejects cross-project (403), missing job (404), non-s3 target (400), inactive target (403), and terminal/expired job (409)', async () => {
    const otherJob = createJob({
      project_id: otherProjectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })
    const crossRes = await request(app)
      .post(`/api/backup-jobs/${otherJob.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar.gz' })
    expect(crossRes.status).toBe(403)

    const missingRes = await request(app)
      .post('/api/backup-jobs/bk_nonexistent/upload-url')
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar.gz' })
    expect(missingRes.status).toBe(404)

    const localJob = createJob({
      project_id: projectId,
      storage_target_id: localTargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })
    const localRes = await request(app)
      .post(`/api/backup-jobs/${localJob.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar.gz' })
    expect(localRes.status).toBe(400)
    db.prepare("UPDATE backup_jobs SET status = 'failed' WHERE id = ?").run(localJob.id)

    const inactiveJob = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })
    db.prepare('UPDATE backup_jobs SET storage_target_id = ? WHERE id = ?').run(
      inactiveTargetId,
      inactiveJob.id,
    )
    const inactiveRes = await request(app)
      .post(`/api/backup-jobs/${inactiveJob.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar.gz' })
    expect(inactiveRes.status).toBe(403)
    db.prepare("UPDATE backup_jobs SET status = 'failed' WHERE id = ?").run(inactiveJob.id)

    const terminalJob = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'success',
      triggered_by: 'manual',
    })
    const terminalRes = await request(app)
      .post(`/api/backup-jobs/${terminalJob.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar.gz' })
    expect(terminalRes.status).toBe(409)

    const expiredJob = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'in_progress',
      triggered_by: 'manual',
    })
    db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(
      new Date(Date.now() - 60_000).toISOString(),
      expiredJob.id,
    )
    const expiredRes = await request(app)
      .post(`/api/backup-jobs/${expiredJob.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar.gz' })
    expect(expiredRes.status).toBe(409)
  })

  it('signs upload_url using s3_public_endpoint when configured', async () => {
    const splitTargetId = createStorageTarget({
      name: `S3 Split ${Date.now()}`,
      type: 's3',
      status: 'active',
      s3_bucket: 'my-bucket',
      s3_region: 'us-east-1',
      s3_endpoint: 'http://rustfs:9000',
      s3_public_endpoint: 'https://s3.public.example.com',
      s3_access_key: 'AKIAEXAMPLE',
      s3_secret_key: 'super-secret-key',
      s3_path: 'backups',
    }).id

    const job = createJob({
      project_id: projectId,
      storage_target_id: splitTargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })

    const res = await request(app)
      .post(`/api/backup-jobs/${job.id}/upload-url`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'archive.tar.gz' })

    expect(res.status).toBe(200)
    expect(new URL(res.body.upload_url).origin).toBe('https://s3.public.example.com')
  })
})
