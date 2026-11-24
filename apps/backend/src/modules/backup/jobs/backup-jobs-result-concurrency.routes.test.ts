import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import { createHash } from 'node:crypto'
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

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('POST /api/backup-jobs/:id/result concurrent retries (HTTP)', () => {
  let app: Express
  let projectId: number
  let backupKey: string
  let s3TargetId: number

  beforeAll(async () => {
    app = await buildApp('full')
  })

  beforeEach(() => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const now = new Date().toISOString()
    const proj = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`Proj Conc ${suffix}`, `PRC-${suffix}`, now, now)
    projectId = Number(proj.lastInsertRowid)
    backupKey = createBackupKey(projectId, 'concurrency-key').key

    s3TargetId = createStorageTarget({
      name: `s3-conc-${suffix}`,
      type: 's3',
      status: 'active',
      s3_endpoint: 'https://s3.example.test',
      s3_region: 'us-east-1',
      s3_bucket: 'test-bucket',
      s3_access_key: 'test-access-key',
      s3_secret_key: 'test-secret-key',
    }).id
  })

  async function startJob(): Promise<string> {
    const res = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ storage_target_id: s3TargetId })
    expect(res.status).toBe(201)
    return res.body.job_id as string
  }

  it('returns 200 OK with persisted job when concurrent matching retry races through verification', async () => {
    const jobId = await startJob()
    const firstVerificationStarted = createDeferred<void>()
    const releaseFirstVerification = createDeferred<void>()
    let headCallCount = 0

    vi.spyOn(S3Client.prototype, 'send').mockImplementation(((command: unknown) =>
      (async () => {
        const cmdName = (command as { constructor?: { name?: string } })?.constructor?.name
        if (cmdName === 'HeadObjectCommand') {
          headCallCount += 1
          if (headCallCount === 1) {
            firstVerificationStarted.resolve()
            await releaseFirstVerification.promise
          }
          return {
            ContentLength: PAYLOAD_BYTES,
            ChecksumSHA256: PAYLOAD_SHA256_B64,
          }
        }
        if (cmdName === 'GetObjectCommand') {
          return {
            Body: Readable.from([Buffer.from(PAYLOAD)]),
            ContentLength: PAYLOAD_BYTES,
          }
        }
        throw new Error(`Unexpected S3 command: ${cmdName}`)
      })()) as never)

    const payload = {
      status: 'success',
      file_name: 'backup.tar.gz',
      bytes_uploaded: PAYLOAD_BYTES,
      sha256: PAYLOAD_SHA256,
    }

    const firstPromise = request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send(payload)
      .then((res) => res)

    await firstVerificationStarted.promise

    const secondRes = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send(payload)

    expect(secondRes.status).toBe(200)
    expect(secondRes.body.status).toBe('success')

    releaseFirstVerification.resolve()
    const firstRes = await firstPromise

    expect(firstRes.status).toBe(200)
    expect(firstRes.body.id).toBe(jobId)
    expect(firstRes.body.status).toBe('success')
    expect(firstRes.body.completed_at).toBe(secondRes.body.completed_at)
  })

  it('returns 409 Conflict when concurrent conflicting retry races through verification', async () => {
    const jobId = await startJob()
    const firstVerificationStarted = createDeferred<void>()
    const releaseFirstVerification = createDeferred<void>()
    let headCallCount = 0

    vi.spyOn(S3Client.prototype, 'send').mockImplementation(((command: unknown) =>
      (async () => {
        const cmdName = (command as { constructor?: { name?: string } })?.constructor?.name
        if (cmdName === 'HeadObjectCommand') {
          headCallCount += 1
          if (headCallCount === 1) {
            firstVerificationStarted.resolve()
            await releaseFirstVerification.promise
          }
          return {
            ContentLength: PAYLOAD_BYTES,
            ChecksumSHA256: PAYLOAD_SHA256_B64,
          }
        }
        if (cmdName === 'GetObjectCommand') {
          return {
            Body: Readable.from([Buffer.from(PAYLOAD)]),
            ContentLength: PAYLOAD_BYTES,
          }
        }
        throw new Error(`Unexpected S3 command: ${cmdName}`)
      })()) as never)

    const firstPromise = request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        file_name: 'backup-a.tar.gz',
        bytes_uploaded: PAYLOAD_BYTES,
        sha256: PAYLOAD_SHA256,
      })
      .then((res) => res)

    await firstVerificationStarted.promise

    const secondRes = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        file_name: 'backup-b.tar.gz',
        bytes_uploaded: PAYLOAD_BYTES,
        sha256: PAYLOAD_SHA256,
      })

    expect(secondRes.status).toBe(200)
    expect(secondRes.body.status).toBe('success')
    expect(secondRes.body.file_name).toBe('backup-b.tar.gz')

    releaseFirstVerification.resolve()
    const firstRes = await firstPromise

    expect(firstRes.status).toBe(409)
  })
})
