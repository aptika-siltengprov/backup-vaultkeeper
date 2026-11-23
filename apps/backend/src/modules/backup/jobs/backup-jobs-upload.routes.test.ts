import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db } from '../../../db.js'
import { buildApp } from '../../../test-utils/build-app.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'

const app = await buildApp()

describe('PUT /api/backup-jobs/:id/upload', () => {
  let rootDir: string
  let projectId: number
  let otherProjectId: number
  let backupKey: string
  let localTargetId: number
  let s3TargetId: number
  let inactiveLocalTargetId: number

  beforeAll(() => {
    rootDir = mkdtempSync(join(tmpdir(), 'backup-upload-test-'))
    const now = new Date().toISOString()

    const p1 = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`UploadProj1 ${Date.now()}`, `UP1_${Date.now()}`, now, now)
    projectId = Number(p1.lastInsertRowid)

    const p2 = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`UploadProj2 ${Date.now()}`, `UP2_${Date.now()}`, now, now)
    otherProjectId = Number(p2.lastInsertRowid)

    backupKey = createBackupKey(projectId, 'upload-test-key').key

    const tLocal = db
      .prepare(
        'INSERT INTO storage_targets (name, type, status, local_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(`LocalUpload ${Date.now()}`, 'local', 'active', rootDir, now, now)
    localTargetId = Number(tLocal.lastInsertRowid)

    const tS3 = db
      .prepare(
        'INSERT INTO storage_targets (name, type, status, s3_bucket, s3_region, s3_access_key, s3_secret_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        `S3Upload ${Date.now()}`,
        's3',
        'active',
        'bucket',
        'us-east-1',
        'AKIA',
        'SECRET',
        now,
        now,
      )
    s3TargetId = Number(tS3.lastInsertRowid)

    const tInactive = db
      .prepare(
        'INSERT INTO storage_targets (name, type, status, local_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(`InactiveLocal ${Date.now()}`, 'local', 'inactive', rootDir, now, now)
    inactiveLocalTargetId = Number(tInactive.lastInsertRowid)
  })

  afterAll(() => {
    rmSync(rootDir, { recursive: true, force: true })
  })

  function insertJob(opts: { id: string; projectId: number; targetId: number; status: string }) {
    const now = new Date().toISOString()
    db.prepare(
      "UPDATE backup_jobs SET status = 'failed', updated_at = ? WHERE project_id = ? AND status IN ('triggered', 'in_progress')",
    ).run(now, opts.projectId)
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, status, triggered_by, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'manual', ?, ?, ?)`,
    ).run(opts.id, opts.projectId, opts.targetId, opts.status, now, now, now)
  }

  it('streams payload to <project_id>/<job_id>/<file_name>, computes bytes_uploaded and sha256, and transitions triggered to in_progress', async () => {
    const jobId = `job-upload-ok-${Date.now()}`
    insertJob({ id: jobId, projectId, targetId: localTargetId, status: 'triggered' })

    const payload = Buffer.from('hello-local-backup-archive-data')
    const expectedSha = createHash('sha256').update(payload).digest('hex')

    const res = await request(app)
      .put(`/api/backup-jobs/${jobId}/upload?file_name=backup.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .set('Content-Type', 'application/octet-stream')
      .send(payload)

    expect(res.status).toBe(200)
    expect(res.body.bytes_uploaded).toBe(payload.length)
    expect(res.body.sha256).toBe(expectedSha)
    expect(res.body.file_path).toBe(`${projectId}/${jobId}/backup.tar.gz`)

    const written = readFileSync(join(rootDir, String(projectId), jobId, 'backup.tar.gz'))
    expect(written.equals(payload)).toBe(true)

    const jobRow = db
      .prepare('SELECT status, lease_expires_at, started_at FROM backup_jobs WHERE id = ?')
      .get(jobId) as { status: string; lease_expires_at: string | null; started_at: string | null }
    expect(jobRow.status).toBe('in_progress')
    expect(jobRow.lease_expires_at).not.toBeNull()
    expect(jobRow.started_at).not.toBeNull()
  })

  it('pairs cleanly with POST /api/backup-jobs/:id/result confirmation', async () => {
    const jobId = `job-upload-result-${Date.now()}`
    insertJob({ id: jobId, projectId, targetId: localTargetId, status: 'triggered' })

    const payload = Buffer.from('paired-result-payload')
    const uploadRes = await request(app)
      .put(`/api/backup-jobs/${jobId}/upload?file_name=paired.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .set('Content-Type', 'application/octet-stream')
      .send(payload)

    expect(uploadRes.status).toBe(200)

    const resultRes = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        file_name: 'paired.tar.gz',
        bytes_uploaded: uploadRes.body.bytes_uploaded,
        sha256: uploadRes.body.sha256,
      })

    expect(resultRes.status).toBe(200)
    expect(resultRes.body.status).toBe('success')
    expect(resultRes.body.sha256).toBe(uploadRes.body.sha256)
  })

  it('rejects non-local (s3) target with 400', async () => {
    const jobId = `job-upload-s3-${Date.now()}`
    insertJob({ id: jobId, projectId, targetId: s3TargetId, status: 'triggered' })

    const res = await request(app)
      .put(`/api/backup-jobs/${jobId}/upload?file_name=backup.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .set('Content-Type', 'application/octet-stream')
      .send(Buffer.from('data'))

    expect(res.status).toBe(400)
  })

  it('rejects inactive local target with 403', async () => {
    const jobId = `job-upload-inactive-${Date.now()}`
    insertJob({ id: jobId, projectId, targetId: inactiveLocalTargetId, status: 'triggered' })

    const res = await request(app)
      .put(`/api/backup-jobs/${jobId}/upload?file_name=backup.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .set('Content-Type', 'application/octet-stream')
      .send(Buffer.from('data'))

    expect(res.status).toBe(403)
  })

  it('rejects cross-Project job with 403', async () => {
    const jobId = `job-upload-cross-${Date.now()}`
    insertJob({
      id: jobId,
      projectId: otherProjectId,
      targetId: localTargetId,
      status: 'triggered',
    })

    const res = await request(app)
      .put(`/api/backup-jobs/${jobId}/upload?file_name=backup.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .set('Content-Type', 'application/octet-stream')
      .send(Buffer.from('data'))

    expect(res.status).toBe(403)
  })

  it('rejects missing or traversal file_name with 400', async () => {
    const jobId = `job-upload-badname-${Date.now()}`
    insertJob({ id: jobId, projectId, targetId: localTargetId, status: 'triggered' })

    const resMissing = await request(app)
      .put(`/api/backup-jobs/${jobId}/upload`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send(Buffer.from('data'))
    expect(resMissing.status).toBe(400)

    const resTraversal = await request(app)
      .put(`/api/backup-jobs/${jobId}/upload?file_name=../evil.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send(Buffer.from('data'))
    expect(resTraversal.status).toBe(400)
  })

  it('removes partial file when upload stream is aborted', async () => {
    const jobId = `job-upload-abort-${Date.now()}`
    insertJob({ id: jobId, projectId, targetId: localTargetId, status: 'triggered' })

    const server = http.createServer(app)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address() as { port: number }

    try {
      await new Promise<void>((resolve) => {
        const req = http.request({
          hostname: '127.0.0.1',
          port: addr.port,
          path: `/api/backup-jobs/${jobId}/upload?file_name=aborted.tar.gz`,
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${backupKey}`,
            'Content-Type': 'application/octet-stream',
            'Transfer-Encoding': 'chunked',
          },
        })
        req.on('error', () => resolve())
        req.write(Buffer.from('partial-chunk-'))
        setTimeout(() => {
          req.destroy()
          resolve()
        }, 50)
      })

      await new Promise((r) => setTimeout(r, 100))
      const partialPath = join(rootDir, String(projectId), jobId, 'aborted.tar.gz')
      expect(existsSync(partialPath)).toBe(false)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })

  it('sweeps expired triggered and in_progress jobs before checking status and rejects with 409', async () => {
    const expiredTriggeredId = `job-upload-exp-trig-${Date.now()}`
    const staleTriggeredAt = new Date(Date.now() - 60_000).toISOString()
    db.prepare(
      "UPDATE backup_jobs SET status = 'failed', updated_at = ? WHERE project_id = ? AND status IN ('triggered', 'in_progress')",
    ).run(staleTriggeredAt, projectId)
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, status, triggered_by, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, 'triggered', 'manual', ?, ?, ?)`,
    ).run(
      expiredTriggeredId,
      projectId,
      localTargetId,
      staleTriggeredAt,
      staleTriggeredAt,
      staleTriggeredAt,
    )

    const resTrig = await request(app)
      .put(`/api/backup-jobs/${expiredTriggeredId}/upload?file_name=backup.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send(Buffer.from('data'))
    expect(resTrig.status).toBe(409)

    const trigRow = db
      .prepare('SELECT status, error_message FROM backup_jobs WHERE id = ?')
      .get(expiredTriggeredId) as { status: string; error_message: string | null }
    expect(trigRow.status).toBe('failed')
    expect(trigRow.error_message).toBe('Job timed out')

    const expiredInProgressId = `job-upload-exp-prog-${Date.now()}`
    const now = new Date().toISOString()
    const pastLease = new Date(Date.now() - 60_000).toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, status, triggered_by, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, 'in_progress', 'manual', ?, ?, ?, ?, ?)`,
    ).run(expiredInProgressId, projectId, localTargetId, now, now, pastLease, now, now)

    const resProg = await request(app)
      .put(`/api/backup-jobs/${expiredInProgressId}/upload?file_name=backup.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send(Buffer.from('data'))
    expect(resProg.status).toBe(409)

    const progRow = db
      .prepare('SELECT status, error_message FROM backup_jobs WHERE id = ?')
      .get(expiredInProgressId) as { status: string; error_message: string | null }
    expect(progRow.status).toBe('failed')
    expect(progRow.error_message).toBe('Job lease expired')
  })

  it('rejects upload with 403 when a symlink in destination directory escapes storage target base directory', async () => {
    const outsideDir = mkdtempSync(join(tmpdir(), 'backup-upload-outside-'))
    const projDir = join(rootDir, String(projectId))
    mkdirSync(projDir, { recursive: true })
    const jobId = `job-upload-symlink-${Date.now()}`
    const symlinkJobDir = join(projDir, jobId)
    symlinkSync(outsideDir, symlinkJobDir)

    try {
      insertJob({ id: jobId, projectId, targetId: localTargetId, status: 'triggered' })

      const res = await request(app)
        .put(`/api/backup-jobs/${jobId}/upload?file_name=escape.tar.gz`)
        .set('Authorization', `Bearer ${backupKey}`)
        .set('Content-Type', 'application/octet-stream')
        .send(Buffer.from('escaped-data'))

      expect(res.status).toBe(403)
      expect(existsSync(join(outsideDir, 'escape.tar.gz'))).toBe(false)
    } finally {
      rmSync(symlinkJobDir, { recursive: true, force: true })
      rmSync(outsideDir, { recursive: true, force: true })
    }
  })

  it('verifies optional X-Content-SHA256 header and rejects malformed or mismatched digests with 400', async () => {
    const payload = Buffer.from('verified-local-upload-payload')
    const expectedSha = createHash('sha256').update(payload).digest('hex')

    const badFormatJobId = `job-upload-bad-sha-fmt-${Date.now()}`
    insertJob({ id: badFormatJobId, projectId, targetId: localTargetId, status: 'triggered' })
    const badFormatRes = await request(app)
      .put(`/api/backup-jobs/${badFormatJobId}/upload?file_name=badfmt.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .set('X-Content-SHA256', 'not-a-sha256')
      .send(payload)
    expect(badFormatRes.status).toBe(400)
    expect(existsSync(join(rootDir, String(projectId), badFormatJobId, 'badfmt.tar.gz'))).toBe(
      false,
    )

    const mismatchJobId = `job-upload-bad-sha-val-${Date.now()}`
    insertJob({ id: mismatchJobId, projectId, targetId: localTargetId, status: 'triggered' })
    const mismatchRes = await request(app)
      .put(`/api/backup-jobs/${mismatchJobId}/upload?file_name=mismatch.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .set('X-Content-SHA256', '0'.repeat(64))
      .send(payload)
    expect(mismatchRes.status).toBe(400)
    expect(existsSync(join(rootDir, String(projectId), mismatchJobId, 'mismatch.tar.gz'))).toBe(
      false,
    )

    const okJobId = `job-upload-ok-sha-${Date.now()}`
    insertJob({ id: okJobId, projectId, targetId: localTargetId, status: 'triggered' })
    const okRes = await request(app)
      .put(`/api/backup-jobs/${okJobId}/upload?file_name=ok.tar.gz`)
      .set('Authorization', `Bearer ${backupKey}`)
      .set('X-Content-SHA256', expectedSha.toUpperCase())
      .send(payload)
    expect(okRes.status).toBe(200)
    expect(okRes.body.sha256).toBe(expectedSha)
    expect(existsSync(join(rootDir, String(projectId), okJobId, 'ok.tar.gz'))).toBe(true)
  })
})
