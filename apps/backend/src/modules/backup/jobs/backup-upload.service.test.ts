import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough, Readable } from 'node:stream'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { streamLocalBackupUpload } from './backup-upload.service.js'
import { getJobById } from './backup-jobs.store.js'

describe('streamLocalBackupUpload hardening', () => {
  let rootDir: string
  let projectId: number
  let localTargetId: number

  beforeAll(() => {
    rootDir = mkdtempSync(join(tmpdir(), 'backup-upload-svc-test-'))
    const now = new Date().toISOString()

    const proj = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`UploadSvcProj ${Date.now()}`, `USP_${Date.now()}`, now, now)
    projectId = Number(proj.lastInsertRowid)

    const target = db
      .prepare(
        'INSERT INTO storage_targets (name, type, status, local_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(`LocalUploadSvc ${Date.now()}`, 'local', 'active', rootDir, now, now)
    localTargetId = Number(target.lastInsertRowid)
  })

  afterAll(() => {
    rmSync(rootDir, { recursive: true, force: true })
  })

  function insertJob(id: string, status: 'triggered' | 'in_progress' = 'triggered') {
    const now = new Date().toISOString()
    db.prepare(
      "UPDATE backup_jobs SET status = 'failed', completed_at = ? WHERE project_id = ? AND status IN ('triggered', 'in_progress')",
    ).run(now, projectId)
    const leaseExpiresAt = new Date(Date.now() + 60_000).toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, status, triggered_by, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?)`,
    ).run(
      id,
      projectId,
      localTargetId,
      status,
      now,
      status === 'in_progress' ? now : null,
      status === 'in_progress' ? leaseExpiresAt : null,
      now,
      now,
    )
  }

  it('rejects upload with 413 early when Content-Length exceeds maxBytes', async () => {
    const jobId = `job-svc-cl-${Date.now()}`
    insertJob(jobId)

    await expect(
      streamLocalBackupUpload(jobId, projectId, 'too-big.tar.gz', Readable.from([]), undefined, {
        rawContentLength: '1024',
        maxBytes: 512,
      }),
    ).rejects.toMatchObject({ statusCode: 413 })
  })

  it('aborts mid-stream with 413 when streamed bytes exceed maxBytes and cleans up temp file', async () => {
    const jobId = `job-svc-stream-${Date.now()}`
    insertJob(jobId)

    const stream = Readable.from([Buffer.alloc(300, 'a'), Buffer.alloc(300, 'b')])
    await expect(
      streamLocalBackupUpload(jobId, projectId, 'stream-big.tar.gz', stream, undefined, {
        maxBytes: 512,
      }),
    ).rejects.toMatchObject({ statusCode: 413 })

    const jobDir = join(rootDir, String(projectId), jobId)
    expect(existsSync(join(jobDir, 'stream-big.tar.gz'))).toBe(false)
    expect(readdirSync(jobDir)).toEqual([])
  })

  it('writes atomically via temp file and preserves existing artifact if SHA-256 check fails', async () => {
    const jobId = `job-svc-atomic-${Date.now()}`
    insertJob(jobId)

    const first = await streamLocalBackupUpload(
      jobId,
      projectId,
      'archive.tar.gz',
      Readable.from([Buffer.from('valid-content')]),
    )
    expect(first.bytes_uploaded).toBe(13)

    const jobDir = join(rootDir, String(projectId), jobId)
    const destPath = join(jobDir, 'archive.tar.gz')
    expect(readFileSync(destPath, 'utf8')).toBe('valid-content')

    await expect(
      streamLocalBackupUpload(
        jobId,
        projectId,
        'archive.tar.gz',
        Readable.from([Buffer.from('corrupted-retry')]),
        '0'.repeat(64),
      ),
    ).rejects.toBeInstanceOf(AppError)

    expect(readFileSync(destPath, 'utf8')).toBe('valid-content')
    expect(readdirSync(jobDir)).toEqual(['archive.tar.gz'])
  })

  it('refreshes lease during streaming and aborts with 409 if job becomes terminal mid-upload', async () => {
    const jobId = `job-svc-lease-${Date.now()}`
    insertJob(jobId, 'in_progress')

    const oldExpiry = new Date(Date.now() + 30_000).toISOString()
    db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(oldExpiry, jobId)

    const stream = new PassThrough()
    const uploadPromise = streamLocalBackupUpload(
      jobId,
      projectId,
      'long.tar.gz',
      stream,
      undefined,
      { leaseRenewalIntervalMs: 0 },
    )

    stream.write(Buffer.from('chunk-1'))
    await new Promise((r) => setTimeout(r, 20))

    const refreshedJob = getJobById(jobId)!
    expect(Date.parse(refreshedJob.lease_expires_at!)).toBeGreaterThan(Date.parse(oldExpiry))

    db.prepare("UPDATE backup_jobs SET status = 'failed', completed_at = ? WHERE id = ?").run(
      new Date().toISOString(),
      jobId,
    )

    stream.write(Buffer.from('chunk-2'))
    stream.end()

    await expect(uploadPromise).rejects.toMatchObject({ statusCode: 409 })

    const jobDir = join(rootDir, String(projectId), jobId)
    expect(existsSync(join(jobDir, 'long.tar.gz'))).toBe(false)
    expect(readdirSync(jobDir)).toEqual([])
  })
})
