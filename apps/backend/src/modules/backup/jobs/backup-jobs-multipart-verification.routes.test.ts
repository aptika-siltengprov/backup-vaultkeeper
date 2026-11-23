import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import type { Express } from 'express'
import request from 'supertest'
import {
  S3Client,
  CreateMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  HeadObjectCommand,
  GetObjectCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createProject } from '../../projects/index.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'
import { createStorageTarget } from '../storage-targets/storage-targets.store.js'
import {
  createJob,
  getActiveJobForProject,
  getJobById,
  sweepExpiredJobs,
} from './backup-jobs.store.js'
import {
  getOpenMultipartUploadForJob,
  getMultipartUploadById,
} from './backup-multipart-upload.store.js'

describe('Backup job S3 multipart O(1) verification and orphan cleanup', () => {
  let app: Express
  let sessionCookie: string
  let projectId: number
  let backupKey: string
  let s3TargetId: number

  beforeAll(async () => {
    app = await buildApp('full')
    const testEmail = `test-mp-verify-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Multipart Verify User',
    })
    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })
    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  let projectCounter = 0

  beforeEach(() => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    projectCounter += 1

    const project = createProject({
      name: `Proj MV ${suffix}`,
      key: `PMV${projectCounter}`,
    })
    projectId = project.id

    backupKey = createBackupKey(projectId, 'Key MV').key

    s3TargetId = createStorageTarget({
      name: `S3 MV ${suffix}`,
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

  function spyS3Send(handler?: (command: unknown) => unknown) {
    return vi.spyOn(S3Client.prototype, 'send').mockImplementation((async (command: unknown) => {
      if (handler) {
        return handler(command)
      }
      if (command instanceof CreateMultipartUploadCommand) {
        return { UploadId: 's3-upload-123' }
      }
      if (command instanceof CompleteMultipartUploadCommand) {
        return { ETag: '"abc123def456-2"' }
      }
      if (command instanceof HeadObjectCommand) {
        return { ContentLength: 10485760, ETag: '"abc123def456-2"' }
      }
      if (command instanceof AbortMultipartUploadCommand) {
        return {}
      }
      return {}
    }) as never)
  }

  async function initiateMultipartForJob(jobId: string, fileName = 'db.sql.gz') {
    const initRes = await request(app)
      .post(`/api/backup-jobs/${jobId}/multipart-uploads`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: fileName })
    expect(initRes.status).toBe(201)
    return initRes.body.upload_id as string
  }

  async function completeMultipartForJob(jobId: string, fileName = 'db.sql.gz') {
    const uploadId = await initiateMultipartForJob(jobId, fileName)
    const completeRes = await request(app)
      .post(`/api/backup-jobs/${jobId}/multipart-uploads/${uploadId}/complete`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        parts: [
          { part_number: 1, etag: '"p1"' },
          { part_number: 2, etag: '"p2"' },
        ],
      })
    expect(completeRes.status).toBe(200)
    return uploadId
  }

  describe('O(1) verification on /result and manual verify', () => {
    it('allows sha256 to be omitted on /result for a completed multipart S3 job and verifies in O(1) without GetObject', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      await completeMultipartForJob(job.id, 'db.sql.gz')
      sendSpy.mockClear()

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({
          status: 'success',
          file_name: 'db.sql.gz',
          bytes_uploaded: 10485760,
          duration_seconds: 12,
        })

      expect(res.status).toBe(200)
      expect(res.body.status).toBe('success')
      expect(res.body.sha256).toBeNull()

      const sentCommands = sendSpy.mock.calls.map((call) => call[0])
      expect(sentCommands.some((c) => c instanceof HeadObjectCommand)).toBe(true)
      expect(sentCommands.some((c) => c instanceof GetObjectCommand)).toBe(false)
    })

    it('stores optional sha256 as metadata on /result for multipart S3 job without triggering GetObject', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      await completeMultipartForJob(job.id, 'db.sql.gz')
      sendSpy.mockClear()

      const sha256 = 'a'.repeat(64)
      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({
          status: 'success',
          file_name: 'db.sql.gz',
          bytes_uploaded: 10485760,
          sha256,
        })

      expect(res.status).toBe(200)
      expect(res.body.status).toBe('success')
      expect(res.body.sha256).toBe(sha256)

      const sentCommands = sendSpy.mock.calls.map((call) => call[0])
      expect(sentCommands.some((c) => c instanceof HeadObjectCommand)).toBe(true)
      expect(sentCommands.some((c) => c instanceof GetObjectCommand)).toBe(false)
    })

    it('fails /result verification when HeadObject ContentLength or ETag mismatches', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      await completeMultipartForJob(job.id, 'db.sql.gz')
      sendSpy.mockRestore()

      spyS3Send((command) => {
        if (command instanceof HeadObjectCommand) {
          return { ContentLength: 10485760, ETag: '"wrong-etag-2"' }
        }
        return {}
      })

      const etagMismatchRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({
          status: 'success',
          file_name: 'db.sql.gz',
          bytes_uploaded: 10485760,
        })

      expect(etagMismatchRes.status).toBe(200)
      expect(etagMismatchRes.body.status).toBe('failed')
      expect(etagMismatchRes.body.error_message).toMatch(/ETag mismatch/i)

      const job2 = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })
      vi.restoreAllMocks()
      const sendSpy2 = spyS3Send()
      await completeMultipartForJob(job2.id, 'db2.sql.gz')
      sendSpy2.mockRestore()

      spyS3Send((command) => {
        if (command instanceof HeadObjectCommand) {
          return { ContentLength: 999, ETag: '"abc123def456-2"' }
        }
        return {}
      })

      const sizeMismatchRes = await request(app)
        .post(`/api/backup-jobs/${job2.id}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({
          status: 'success',
          file_name: 'db2.sql.gz',
          bytes_uploaded: 10485760,
        })

      expect(sizeMismatchRes.status).toBe(200)
      expect(sizeMismatchRes.body.status).toBe('failed')
      expect(sizeMismatchRes.body.error_message).toMatch(/Size mismatch/i)
    })

    it('verifies completed multipart S3 job in O(1) via manual POST /api/backup-jobs/:id/verify without GetObject', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      await completeMultipartForJob(job.id, 'db.sql.gz')
      await request(app)
        .post(`/api/backup-jobs/${job.id}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({
          status: 'success',
          file_name: 'db.sql.gz',
          bytes_uploaded: 10485760,
          sha256: 'b'.repeat(64),
        })

      sendSpy.mockClear()

      const verifyRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/verify`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(verifyRes.status).toBe(201)
      expect(verifyRes.body.status).toBe('success')
      expect(verifyRes.body.file_size_on_target).toBe(10485760)

      const sentCommands = sendSpy.mock.calls.map((call) => call[0])
      expect(sentCommands.some((c) => c instanceof HeadObjectCommand)).toBe(true)
      expect(sentCommands.some((c) => c instanceof GetObjectCommand)).toBe(false)
    })
  })

  describe('Orphan multipart upload cleanup', () => {
    it('aborts open multipart upload on job cancel and tolerates S3 abort failure', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const uploadId = await initiateMultipartForJob(job.id, 'db.sql.gz')
      sendSpy.mockRestore()

      const abortSpy = spyS3Send((command) => {
        if (command instanceof AbortMultipartUploadCommand) {
          throw new Error('S3 network outage')
        }
        return {}
      })

      const cancelRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/cancel?app_id=${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(cancelRes.status).toBe(200)
      expect(cancelRes.body.status).toBe('failed')
      expect(
        abortSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand),
      ).toBe(true)
      expect(getOpenMultipartUploadForJob(job.id)).toBeUndefined()
      expect(getMultipartUploadById(uploadId)?.status).toBe('aborted')
    })

    it('aborts open multipart upload when /result reports status failed', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const uploadId = await initiateMultipartForJob(job.id, 'db.sql.gz')
      sendSpy.mockClear()

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({
          status: 'failed',
          error_message: 'pg_dump exited 1',
        })

      expect(res.status).toBe(200)
      expect(res.body.status).toBe('failed')
      expect(
        sendSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand),
      ).toBe(true)
      expect(getOpenMultipartUploadForJob(job.id)).toBeUndefined()
      expect(getMultipartUploadById(uploadId)?.status).toBe('aborted')
    })

    it('aborts open multipart upload when expired job lease is swept', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const uploadId = await initiateMultipartForJob(job.id, 'db.sql.gz')
      sendSpy.mockClear()

      const pastIso = new Date(Date.now() - 60_000).toISOString()
      db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(pastIso, job.id)

      const swept = sweepExpiredJobs(projectId)
      expect(swept).toBe(1)
      expect(getJobById(job.id)?.status).toBe('failed')

      await vi.waitFor(() => {
        expect(
          sendSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand),
        ).toBe(true)
        expect(getMultipartUploadById(uploadId)?.status).toBe('aborted')
      })
    })

    it('aborts open multipart upload when internal active-job lookup sweeps expired lease', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const uploadId = await initiateMultipartForJob(job.id, 'db.sql.gz')
      sendSpy.mockClear()

      const pastIso = new Date(Date.now() - 60_000).toISOString()
      db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(pastIso, job.id)

      expect(getActiveJobForProject(projectId)).toBeNull()
      expect(getJobById(job.id)?.status).toBe('failed')

      await vi.waitFor(() => {
        expect(
          sendSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand),
        ).toBe(true)
        expect(getMultipartUploadById(uploadId)?.status).toBe('aborted')
      })
    })
  })
})
