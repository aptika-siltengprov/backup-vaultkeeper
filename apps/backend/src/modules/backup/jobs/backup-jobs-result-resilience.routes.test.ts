import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { S3Client } from '@aws-sdk/client-s3'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'
import { createStorageTarget } from '../storage-targets/storage-targets.store.js'

const PAYLOAD = 'backup-archive-content'
const PAYLOAD_BYTES = Buffer.byteLength(PAYLOAD)
const PAYLOAD_SHA256 = createHash('sha256').update(PAYLOAD).digest('hex')
const PAYLOAD_SHA256_B64 = Buffer.from(PAYLOAD_SHA256, 'hex').toString('base64')

describe('Backup verification transient error resilience (HTTP)', () => {
  let app: Express
  let sessionCookie: string
  let projectId: number
  let backupKey: string
  let s3TargetId: number
  let localTargetId: number
  let localDir: string

  beforeAll(async () => {
    app = await buildApp('full')
    const testEmail = `test-resilience-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Resilience Test User',
    })
    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })
    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    localDir = mkdtempSync(join(tmpdir(), 'backup-resilience-test-'))
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const now = new Date().toISOString()
    const proj = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`Proj Res ${suffix}`, `PRR-${suffix}`, now, now)
    projectId = Number(proj.lastInsertRowid)
    backupKey = createBackupKey(projectId, 'resilience-key').key

    s3TargetId = createStorageTarget({
      name: `s3-res-${suffix}`,
      type: 's3',
      status: 'active',
      s3_endpoint: 'https://s3.example.test',
      s3_region: 'us-east-1',
      s3_bucket: 'backups-bucket',
      s3_access_key: 'ak',
      s3_secret_key: 'sk',
    }).id

    localTargetId = createStorageTarget({
      name: `local-res-${suffix}`,
      type: 'local',
      status: 'active',
      local_path: localDir,
    }).id
  })

  afterEach(() => {
    vi.restoreAllMocks()
    rmSync(localDir, { recursive: true, force: true })
  })

  function insertJob(
    id: string,
    targetId: number,
    options?: { status?: 'triggered' | 'in_progress' | 'success'; leaseOffsetMs?: number },
  ): void {
    const status = options?.status ?? 'in_progress'
    const now = new Date().toISOString()
    const lease = new Date(Date.now() + (options?.leaseOffsetMs ?? 60_000)).toISOString()
    const startedAt = status === 'triggered' ? null : now
    const filePath = status === 'success' ? `${projectId}/${id}/backup.tar.gz` : null
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, status, triggered_by, triggered_at, started_at, lease_expires_at, file_name, file_path, bytes_uploaded, sha256, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      projectId,
      projectId,
      targetId,
      status,
      now,
      startedAt,
      status === 'triggered' ? null : lease,
      status === 'success' ? 'backup.tar.gz' : null,
      filePath,
      status === 'success' ? PAYLOAD_BYTES : null,
      status === 'success' ? PAYLOAD_SHA256 : null,
      now,
      now,
    )
  }

  function getVerifications(
    jobId: string,
  ): Array<{ status: string; error_message: string | null }> {
    return db
      .prepare(
        'SELECT status, error_message FROM backup_file_verifications WHERE backup_job_id = ?',
      )
      .all(jobId) as Array<{ status: string; error_message: string | null }>
  }

  function getJobRow(jobId: string): {
    status: string
    started_at: string | null
    lease_expires_at: string | null
    error_message: string | null
  } {
    return db
      .prepare(
        'SELECT status, started_at, lease_expires_at, error_message FROM backup_jobs WHERE id = ?',
      )
      .get(jobId) as {
      status: string
      started_at: string | null
      lease_expires_at: string | null
      error_message: string | null
    }
  }

  function postResult(jobId: string) {
    return request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: PAYLOAD_BYTES,
        file_name: 'backup.tar.gz',
        sha256: PAYLOAD_SHA256,
      })
  }

  it('retries transient S3 503 on HeadObject and succeeds on attempt 2', async () => {
    const jobId = `job-s3-retry-head-${Date.now()}`
    insertJob(jobId, s3TargetId)

    const transient503 = Object.assign(new Error('Service Unavailable'), {
      name: 'ServiceUnavailable',
      $metadata: { httpStatusCode: 503 },
    })

    const sendSpy = vi
      .spyOn(S3Client.prototype, 'send')
      .mockRejectedValueOnce(transient503)
      .mockResolvedValueOnce({
        ContentLength: PAYLOAD_BYTES,
        ChecksumSHA256: PAYLOAD_SHA256_B64,
      } as never)

    const res = await postResult(jobId)

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('success')
    expect(sendSpy).toHaveBeenCalledTimes(2)
    expect(getVerifications(jobId)).toEqual([{ status: 'success', error_message: null }])
  })

  it('retries mid-stream GetObject error during SHA-256 fallback and succeeds on attempt 2', async () => {
    const jobId = `job-s3-retry-stream-${Date.now()}`
    insertJob(jobId, s3TargetId)

    const failingStream = new Readable({
      read() {
        this.destroy(new Error('socket hang up'))
      },
    })

    const sendSpy = vi
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValueOnce({ ContentLength: PAYLOAD_BYTES } as never)
      .mockResolvedValueOnce({ Body: failingStream } as never)
      .mockResolvedValueOnce({ ContentLength: PAYLOAD_BYTES } as never)
      .mockResolvedValueOnce({ Body: Readable.from([PAYLOAD]) } as never)

    const res = await postResult(jobId)

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('success')
    expect(sendSpy).toHaveBeenCalledTimes(4)
    expect(getVerifications(jobId)).toEqual([{ status: 'success', error_message: null }])
  })

  it('returns 503, keeps job in_progress with extended lease, and allows retry to succeed on persistent S3 5xx', async () => {
    const jobId = `job-s3-persist-${Date.now()}`
    insertJob(jobId, s3TargetId, { status: 'in_progress', leaseOffsetMs: 10_000 })
    const initialLease = getJobRow(jobId).lease_expires_at!

    const netErr = Object.assign(new Error('Connection reset by peer'), { code: 'ECONNRESET' })
    const sendSpy = vi
      .spyOn(S3Client.prototype, 'send')
      .mockRejectedValueOnce(netErr)
      .mockRejectedValueOnce(netErr)
      .mockRejectedValueOnce(netErr)
      .mockResolvedValueOnce({
        ContentLength: PAYLOAD_BYTES,
        ChecksumSHA256: PAYLOAD_SHA256_B64,
      } as never)

    const firstRes = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: PAYLOAD_BYTES,
        file_name: 'backup.tar.gz',
        sha256: PAYLOAD_SHA256,
      })

    expect(firstRes.status).toBe(503)
    expect(sendSpy).toHaveBeenCalledTimes(3)
    expect(getVerifications(jobId)).toHaveLength(0)

    const afterFirst = getJobRow(jobId)
    expect(afterFirst.status).toBe('in_progress')
    expect(afterFirst.error_message).toBeNull()
    expect(new Date(afterFirst.lease_expires_at!).getTime()).toBeGreaterThan(
      new Date(initialLease).getTime(),
    )

    const retryRes = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: PAYLOAD_BYTES,
        file_name: 'backup.tar.gz',
        sha256: PAYLOAD_SHA256,
      })

    expect(retryRes.status).toBe(200)
    expect(retryRes.body.status).toBe('success')
    expect(getVerifications(jobId)).toEqual([{ status: 'success', error_message: null }])
  })

  it('transitions triggered job to in_progress with active lease before returning 503', async () => {
    const jobId = `job-triggered-503-${Date.now()}`
    insertJob(jobId, s3TargetId, { status: 'triggered' })

    const err503 = Object.assign(new Error('SlowDown'), {
      name: 'SlowDown',
      $metadata: { httpStatusCode: 503 },
    })
    vi.spyOn(S3Client.prototype, 'send')
      .mockRejectedValueOnce(err503)
      .mockRejectedValueOnce(err503)
      .mockRejectedValueOnce(err503)
      .mockResolvedValueOnce({
        ContentLength: PAYLOAD_BYTES,
        ChecksumSHA256: PAYLOAD_SHA256_B64,
      } as never)

    const firstRes = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: PAYLOAD_BYTES,
        file_name: 'backup.tar.gz',
        sha256: PAYLOAD_SHA256,
      })

    expect(firstRes.status).toBe(503)
    const afterFirst = getJobRow(jobId)
    expect(afterFirst.status).toBe('in_progress')
    expect(afterFirst.started_at).not.toBeNull()
    expect(afterFirst.lease_expires_at).not.toBeNull()
    expect(getVerifications(jobId)).toHaveLength(0)

    const retryRes = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: PAYLOAD_BYTES,
        file_name: 'backup.tar.gz',
        sha256: PAYLOAD_SHA256,
      })

    expect(retryRes.status).toBe(200)
    expect(retryRes.body.status).toBe('success')
  })

  it('treats S3 NoSuchBucket (404) as 503 infrastructure error without retrying or failing job', async () => {
    const jobId = `job-s3-nosuchbucket-${Date.now()}`
    insertJob(jobId, s3TargetId)

    const noSuchBucket = Object.assign(new Error('The specified bucket does not exist'), {
      name: 'NoSuchBucket',
      $metadata: { httpStatusCode: 404 },
    })
    const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(noSuchBucket)

    const res = await postResult(jobId)

    expect(res.status).toBe(503)
    expect(sendSpy).toHaveBeenCalledTimes(1)
    expect(getJobRow(jobId).status).toBe('in_progress')
    expect(getVerifications(jobId)).toHaveLength(0)
  })

  it('treats missing Local Storage Target base directory as 503 without failing job', async () => {
    const jobId = `job-local-missing-base-${Date.now()}`
    insertJob(jobId, localTargetId)
    rmSync(localDir, { recursive: true, force: true })

    const res = await postResult(jobId)

    expect(res.status).toBe(503)
    expect(getJobRow(jobId).status).toBe('in_progress')
    expect(getVerifications(jobId)).toHaveLength(0)
  })

  it('fails fast after 1 attempt on definitive S3 NotFound (404) and marks job failed', async () => {
    const jobId = `job-s3-notfound-${Date.now()}`
    insertJob(jobId, s3TargetId)

    const notFound = Object.assign(new Error('Not Found'), {
      name: 'NotFound',
      $metadata: { httpStatusCode: 404 },
    })
    const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(notFound)

    const res = await postResult(jobId)

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('failed')
    expect(sendSpy).toHaveBeenCalledTimes(1)
    expect(getVerifications(jobId)).toHaveLength(1)
    expect(getVerifications(jobId)[0].status).toBe('failed')
  })

  it('marks job failed when local base directory exists but artifact file is missing', async () => {
    const jobId = `job-local-missing-file-${Date.now()}`
    insertJob(jobId, localTargetId)
    mkdirSync(join(localDir, String(projectId), jobId), { recursive: true })

    const res = await postResult(jobId)

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('failed')
    expect(getVerifications(jobId)).toHaveLength(1)
    expect(getVerifications(jobId)[0].status).toBe('failed')
  })

  it('returns 503 on manual POST /api/backup-jobs/:id/verify without inserting a failed verification row', async () => {
    const jobId = `job-manual-verify-503-${Date.now()}`
    insertJob(jobId, s3TargetId, { status: 'success' })

    const err503 = Object.assign(new Error('Service Unavailable'), {
      name: 'ServiceUnavailable',
      $metadata: { httpStatusCode: 503 },
    })
    vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(err503)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/verify`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    expect(res.status).toBe(503)
    expect(getVerifications(jobId)).toHaveLength(0)

    // Sanity check: local file verification succeeds when base dir and file exist
    const localJobId = `job-local-ok-${Date.now()}`
    insertJob(localJobId, localTargetId, { status: 'success' })
    const dir = join(localDir, String(projectId), localJobId)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'backup.tar.gz'), PAYLOAD)

    const okRes = await request(app)
      .post(`/api/backup-jobs/${localJobId}/verify`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    expect(okRes.status).toBe(201)
    expect(okRes.body.status).toBe('success')
  })
})
