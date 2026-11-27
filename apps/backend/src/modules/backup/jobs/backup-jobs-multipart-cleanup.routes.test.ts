import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import type { Express } from 'express'
import request from 'supertest'
import {
  S3Client,
  CreateMultipartUploadCommand,
  AbortMultipartUploadCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createProject, updateProject } from '../../projects/index.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'
import { createStorageTarget } from '../storage-targets/storage-targets.store.js'
import { createJob, getJobById } from './backup-jobs.store.js'
import {
  getActiveJobForProject,
  sweepExpiredJobsAndCleanup,
} from './backup-jobs-lifecycle.service.js'
import {
  getOpenMultipartUploadForJob,
  getMultipartUploadById,
} from './backup-multipart-upload.store.js'

describe('Backup job S3 multipart orphan cleanup', () => {
  let app: Express
  let sessionCookie: string
  let projectId: number
  let backupKey: string
  let s3TargetId: number

  beforeAll(async () => {
    app = await buildApp('full')
    const testEmail = `test-mp-cleanup-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Multipart Cleanup User',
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
      name: `Proj MC ${suffix}`,
      key: `PMC${projectCounter}`,
    })
    projectId = project.id

    backupKey = createBackupKey(projectId, 'Key MC').key

    s3TargetId = createStorageTarget({
      name: `S3 MC ${suffix}`,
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
    expect(abortSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand)).toBe(
      true,
    )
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
    expect(sendSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand)).toBe(
      true,
    )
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

    const swept = await sweepExpiredJobsAndCleanup(projectId)
    expect(swept).toBe(1)
    expect(getJobById(job.id)?.status).toBe('failed')
    expect(sendSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand)).toBe(
      true,
    )
    expect(getMultipartUploadById(uploadId)?.status).toBe('aborted')
  })

  it('aborts open multipart upload when a late /heartbeat sweeps an expired job', async () => {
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

    const hbRes = await request(app)
      .post(`/api/backup-jobs/${job.id}/heartbeat`)
      .set('Authorization', `Bearer ${backupKey}`)

    expect(hbRes.status).toBe(409)
    expect(getJobById(job.id)?.status).toBe('failed')

    await vi.waitFor(() => {
      expect(
        sendSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand),
      ).toBe(true)
      expect(getMultipartUploadById(uploadId)?.status).toBe('aborted')
    })
  })

  it('aborts open multipart upload when getActiveJobForProject sweeps an expired job', async () => {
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

  it('aborts open multipart upload when project is archived', async () => {
    const sendSpy = spyS3Send()
    const job = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })

    const uploadId = await initiateMultipartForJob(job.id, 'db.sql.gz')
    sendSpy.mockClear()

    updateProject(projectId, { archived: true })
    expect(getJobById(job.id)?.status).toBe('rejected')

    await vi.waitFor(() => {
      expect(
        sendSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand),
      ).toBe(true)
      expect(getMultipartUploadById(uploadId)?.status).toBe('aborted')
    })
  })

  it('aborts open multipart upload when /result fails with verification_failed', async () => {
    const sendSpy = spyS3Send((command) => {
      if (command instanceof CreateMultipartUploadCommand) {
        return { UploadId: 's3-upload-verify-fail' }
      }
      if (command instanceof HeadObjectCommand) {
        throw Object.assign(new Error('NotFound'), {
          name: 'NotFound',
          $metadata: { httpStatusCode: 404 },
        })
      }
      return {}
    })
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
        status: 'success',
        file_name: 'db.sql.gz',
        bytes_uploaded: 100,
        sha256: 'a'.repeat(64),
      })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('failed')
    expect(res.body.failure_reason).toBe('verification_failed')
    expect(sendSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand)).toBe(
      true,
    )
    expect(getMultipartUploadById(uploadId)?.status).toBe('aborted')
  })

  it('aborts S3 multipart upload and returns 409 if job becomes terminal while CreateMultipartUpload is in flight', async () => {
    const job = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })

    const sendSpy = spyS3Send((command) => {
      if (command instanceof CreateMultipartUploadCommand) {
        db.prepare("UPDATE backup_jobs SET status = 'rejected', completed_at = ? WHERE id = ?").run(
          new Date().toISOString(),
          job.id,
        )
        return { UploadId: 's3-upload-race-123' }
      }
      return {}
    })

    const initRes = await request(app)
      .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'db.sql.gz' })

    expect(initRes.status).toBe(409)
    expect(getOpenMultipartUploadForJob(job.id)).toBeUndefined()
    expect(sendSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand)).toBe(
      true,
    )
  })

  it('cleans up orphaned open multipart uploads for already-terminal jobs during global sweep', async () => {
    const sendSpy = spyS3Send()
    const job = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })

    const uploadId = await initiateMultipartForJob(job.id, 'db.sql.gz')
    sendSpy.mockClear()

    db.prepare("UPDATE backup_jobs SET status = 'failed', completed_at = ? WHERE id = ?").run(
      new Date().toISOString(),
      job.id,
    )

    await sweepExpiredJobsAndCleanup()
    expect(sendSpy.mock.calls.some((call) => call[0] instanceof AbortMultipartUploadCommand)).toBe(
      true,
    )
    expect(getMultipartUploadById(uploadId)?.status).toBe('aborted')
  })
})
