import { describe, it, expect, beforeEach, vi } from 'vitest'
import request from 'supertest'
import {
  S3Client,
  CreateMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  HeadObjectCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createProject } from '../../projects/index.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'
import { createStorageTarget } from '../storage-targets/storage-targets.store.js'
import { createJob, getJobById } from './backup-jobs.store.js'

const app = await buildApp()

describe('Backup job S3 multipart upload endpoints', () => {
  let projectId: number
  let backupKey: string
  let s3TargetId: number

  beforeEach(() => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    projectId = createProject({ name: `Proj A ${suffix}`, key: `PA-${suffix}` }).id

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

  describe('POST /api/backup-jobs/:id/multipart-uploads', () => {
    it('initiates an S3 multipart upload, transitions triggered job to in_progress with lease, and returns 201', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'archive.tar.gz', content_type: 'application/gzip' })

      expect(res.status).toBe(201)
      expect(res.body).toEqual({
        upload_id: expect.any(String),
        file_path: `${projectId}/${job.id}/archive.tar.gz`,
        status: 'open',
      })

      expect(sendSpy).toHaveBeenCalledTimes(1)
      const cmd = sendSpy.mock.calls[0]?.[0] as CreateMultipartUploadCommand
      expect(cmd).toBeInstanceOf(CreateMultipartUploadCommand)
      expect(cmd.input).toEqual({
        Bucket: 'my-bucket',
        Key: `backups/${projectId}/${job.id}/archive.tar.gz`,
        ContentType: 'application/gzip',
      })

      const updated = getJobById(job.id)
      expect(updated?.status).toBe('in_progress')
      expect(updated?.lease_expires_at).toBeTruthy()
    })

    it('returns 200 idempotently when re-initiated with the same file_name while open', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const first = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'archive.tar.gz' })

      expect(first.status).toBe(201)

      const second = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'archive.tar.gz' })

      expect(second.status).toBe(200)
      expect(second.body).toEqual(first.body)
      expect(sendSpy).toHaveBeenCalledTimes(1)
    })

    it('returns 409 when initiating a second open multipart upload with a different file_name', async () => {
      spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const first = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'first.tar.gz' })
      expect(first.status).toBe(201)

      const second = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'second.tar.gz' })

      expect(second.status).toBe(409)
    })
  })

  describe('POST /api/backup-jobs/:id/multipart-uploads/:uploadId/parts', () => {
    it('signs UploadPart grants with real SigV4 params, clamps TTL to remaining lease, and allows re-signing on retry', async () => {
      spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const initRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'stream.tar.gz' })
      const uploadId = initRes.body.upload_id as string

      const shortLease = new Date(Date.now() + 120 * 1000).toISOString()
      db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(shortLease, job.id)

      const signRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId}/parts`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ part_numbers: [1, 2] })

      expect(signRes.status).toBe(200)
      expect(signRes.body.upload_id).toBe(uploadId)
      expect(typeof signRes.body.expires_at).toBe('string')
      expect(signRes.body.parts).toHaveLength(2)

      for (const [idx, expectedPart] of [1, 2].entries()) {
        const part = signRes.body.parts[idx]
        expect(part.part_number).toBe(expectedPart)
        expect(part.method).toBe('PUT')
        const parsed = new URL(part.upload_url)
        expect(parsed.pathname).toContain(`/my-bucket/backups/${projectId}/${job.id}/stream.tar.gz`)
        expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256')
        expect(parsed.searchParams.get('partNumber')).toBe(String(expectedPart))
        expect(parsed.searchParams.get('uploadId')).toBe('s3-upload-123')
        const expiresParam = Number(parsed.searchParams.get('X-Amz-Expires'))
        expect(expiresParam).toBeGreaterThan(0)
        expect(expiresParam).toBeLessThanOrEqual(120)
      }

      // Re-signing part 2 on retry succeeds while lease is active
      const retryRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId}/parts`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ part_numbers: [2] })
      expect(retryRes.status).toBe(200)
      expect(retryRes.body.parts).toHaveLength(1)
      expect(retryRes.body.parts[0].part_number).toBe(2)
    })

    it('signs multipart part URLs with s3_public_endpoint while keeping init on s3_endpoint', async () => {
      let initHost: string | undefined
      vi.spyOn(S3Client.prototype, 'send').mockImplementation(function (
        this: S3Client,
        cmd: unknown,
      ) {
        if (cmd instanceof CreateMultipartUploadCommand) {
          return Promise.resolve(this.config.endpoint?.()).then((ep) => {
            initHost = ep?.hostname
            return { UploadId: 's3-upload-public' } as never
          })
        }
        return Promise.resolve({} as never)
      } as never)

      const splitTarget = createStorageTarget({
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
      })

      const job = createJob({
        project_id: projectId,
        storage_target_id: splitTarget.id,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const initRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'stream.tar.gz' })
      expect(initRes.status).toBe(201)
      expect(initHost).toBe('rustfs')

      const signRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${initRes.body.upload_id}/parts`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ part_numbers: [1] })

      expect(signRes.status).toBe(200)
      const parsed = new URL(signRes.body.parts[0].upload_url)
      expect(parsed.origin).toBe('https://s3.public.example.com')
    })
  })

  describe('POST /api/backup-jobs/:id/multipart-uploads/:uploadId/complete', () => {
    it('sorts parts ascending, completes S3 upload, records normalized etag and bytes_uploaded, and leaves job in_progress', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const initRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'big.tar.gz' })
      const uploadId = initRes.body.upload_id as string

      const completeRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId}/complete`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({
          parts: [
            { part_number: 2, etag: '"etag-2"' },
            { part_number: 1, etag: '"etag-1"' },
          ],
        })

      expect(completeRes.status).toBe(200)
      expect(completeRes.body).toEqual({
        upload_id: uploadId,
        file_path: `${projectId}/${job.id}/big.tar.gz`,
        etag: 'abc123def456-2',
        bytes_uploaded: 10485760,
      })

      const sentCommands = sendSpy.mock.calls.map((c: unknown[]) => c[0])
      const completeCmd = sentCommands.find(
        (c): c is CompleteMultipartUploadCommand => c instanceof CompleteMultipartUploadCommand,
      )!
      expect(completeCmd).toBeDefined()
      expect(completeCmd.input).toEqual({
        Bucket: 'my-bucket',
        Key: `backups/${projectId}/${job.id}/big.tar.gz`,
        UploadId: 's3-upload-123',
        MultipartUpload: {
          Parts: [
            { PartNumber: 1, ETag: '"etag-1"' },
            { PartNumber: 2, ETag: '"etag-2"' },
          ],
        },
      })

      const headCmd = sentCommands.find(
        (c): c is HeadObjectCommand => c instanceof HeadObjectCommand,
      )!
      expect(headCmd).toBeDefined()
      expect(headCmd.input).toEqual({
        Bucket: 'my-bucket',
        Key: `backups/${projectId}/${job.id}/big.tar.gz`,
      })

      const jobAfter = getJobById(job.id)
      expect(jobAfter?.status).toBe('in_progress')
    })

    it('replays 200 OK with stored fields when multipart upload is already completed', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const initRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'big.tar.gz' })
      const uploadId = initRes.body.upload_id as string

      const firstComplete = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId}/complete`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ parts: [{ part_number: 1, etag: '"etag-1"' }] })
      expect(firstComplete.status).toBe(200)

      sendSpy.mockClear()

      // Expire the job lease before retrying /complete to verify open-state/lease guards are bypassed
      db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(
        new Date(Date.now() - 60_000).toISOString(),
        job.id,
      )

      const retryRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId}/complete`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ parts: [{ part_number: 1, etag: '"etag-1"' }] })

      expect(retryRes.status).toBe(200)
      expect(retryRes.body).toEqual({
        upload_id: uploadId,
        file_path: `${projectId}/${job.id}/big.tar.gz`,
        etag: 'abc123def456-2',
        bytes_uploaded: 10485760,
      })
      expect(sendSpy).not.toHaveBeenCalled()
    })

    it('recovers via HeadObject and returns 200 OK when CompleteMultipartUpload returns NoSuchUpload but object exists', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const initRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'big.tar.gz' })
      const uploadId = initRes.body.upload_id as string

      sendSpy.mockImplementation(((command: unknown) => {
        if (command instanceof CompleteMultipartUploadCommand) {
          return Promise.reject(
            Object.assign(new Error('The specified upload does not exist.'), {
              name: 'NoSuchUpload',
              $metadata: { httpStatusCode: 404 },
            }),
          )
        }
        if (command instanceof HeadObjectCommand) {
          return Promise.resolve({ ETag: '"recovered-etag-2"', ContentLength: 2048 })
        }
        return Promise.resolve({})
      }) as never)

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId}/complete`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ parts: [{ part_number: 1, etag: '"etag-1"' }] })

      expect(res.status).toBe(200)
      expect(res.body).toEqual({
        upload_id: uploadId,
        file_path: `${projectId}/${job.id}/big.tar.gz`,
        etag: 'recovered-etag-2',
        bytes_uploaded: 2048,
      })
    })

    it('returns 409 Conflict when CompleteMultipartUpload returns NoSuchUpload and HeadObject returns NotFound', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const initRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'big.tar.gz' })
      const uploadId = initRes.body.upload_id as string

      sendSpy.mockImplementation(((command: unknown) => {
        if (command instanceof CompleteMultipartUploadCommand) {
          return Promise.reject(
            Object.assign(new Error('The specified upload does not exist.'), {
              name: 'NoSuchUpload',
              $metadata: { httpStatusCode: 404 },
            }),
          )
        }
        if (command instanceof HeadObjectCommand) {
          return Promise.reject(
            Object.assign(new Error('Not Found'), {
              name: 'NotFound',
              $metadata: { httpStatusCode: 404 },
            }),
          )
        }
        return Promise.resolve({})
      }) as never)

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId}/complete`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ parts: [{ part_number: 1, etag: '"etag-1"' }] })

      expect(res.status).toBe(409)
      expect(res.body.message).toMatch(/no longer exists on S3/i)
    })

    it.each(['EntityTooSmall', 'InvalidPart', 'InvalidPartOrder', 'MalformedXML'])(
      'maps S3 %s error during CompleteMultipartUpload to 400 Bad Request',
      async (errorCode) => {
        const sendSpy = spyS3Send()
        const job = createJob({
          project_id: projectId,
          storage_target_id: s3TargetId,
          status: 'triggered',
          triggered_by: 'manual',
        })

        const initRes = await request(app)
          .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
          .set('Authorization', `Bearer ${backupKey}`)
          .send({ file_name: 'big.tar.gz' })
        const uploadId = initRes.body.upload_id as string

        sendSpy.mockImplementation(((command: unknown) => {
          if (command instanceof CompleteMultipartUploadCommand) {
            return Promise.reject(
              Object.assign(new Error(`S3 error: ${errorCode}`), {
                name: errorCode,
                $metadata: { httpStatusCode: 400 },
              }),
            )
          }
          return Promise.resolve({})
        }) as never)

        const res = await request(app)
          .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId}/complete`)
          .set('Authorization', `Bearer ${backupKey}`)
          .send({ parts: [{ part_number: 1, etag: '"etag-1"' }] })

        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(new RegExp(errorCode))
      },
    )
  })

  describe('POST /api/backup-jobs/:id/multipart-uploads/:uploadId/abort', () => {
    it('aborts an open multipart upload, handles re-abort idempotently, and rejects abort on completed upload with 409', async () => {
      const sendSpy = spyS3Send()
      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const initRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'aborted.tar.gz' })
      const uploadId = initRes.body.upload_id as string

      const abortRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId}/abort`)
        .set('Authorization', `Bearer ${backupKey}`)
      expect(abortRes.status).toBe(200)
      expect(abortRes.body).toEqual({ upload_id: uploadId, status: 'aborted' })

      const abortCmds = sendSpy.mock.calls
        .map((c: unknown[]) => c[0])
        .filter((c): c is AbortMultipartUploadCommand => c instanceof AbortMultipartUploadCommand)
      expect(abortCmds).toHaveLength(1)

      // Idempotent re-abort does not call S3 again
      const reAbortRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId}/abort`)
        .set('Authorization', `Bearer ${backupKey}`)
      expect(reAbortRes.status).toBe(200)
      expect(reAbortRes.body).toEqual({ upload_id: uploadId, status: 'aborted' })

      // Initiate a new upload on the same job (now that the previous one is aborted), complete it, then abort -> 409
      const init2 = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: 'done.tar.gz' })
      expect(init2.status).toBe(201)
      const uploadId2 = init2.body.upload_id as string

      const completeRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId2}/complete`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ parts: [{ part_number: 1, etag: '"etag-1"' }] })
      expect(completeRes.status).toBe(200)

      const abortCompletedRes = await request(app)
        .post(`/api/backup-jobs/${job.id}/multipart-uploads/${uploadId2}/abort`)
        .set('Authorization', `Bearer ${backupKey}`)
      expect(abortCompletedRes.status).toBe(409)
    })

    it('handles concurrent initiate race idempotently for same file_name and 409 for different file_name', async () => {
      let createCount = 0
      const sendSpy = spyS3Send(async (command) => {
        if (command instanceof CreateMultipartUploadCommand) {
          createCount += 1
          const id = `s3-race-${createCount}`
          await new Promise((resolve) => setTimeout(resolve, 10))
          return { UploadId: id }
        }
        if (command instanceof AbortMultipartUploadCommand) {
          return {}
        }
        return {}
      })

      const job = createJob({
        project_id: projectId,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })

      const [r1, r2] = await Promise.all([
        request(app)
          .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
          .set('Authorization', `Bearer ${backupKey}`)
          .send({ file_name: 'race.tar.gz' }),
        request(app)
          .post(`/api/backup-jobs/${job.id}/multipart-uploads`)
          .set('Authorization', `Bearer ${backupKey}`)
          .send({ file_name: 'race.tar.gz' }),
      ])

      const statuses = [r1.status, r2.status].sort()
      expect(statuses).toEqual([200, 201])
      expect(r1.body.upload_id).toBe(r2.body.upload_id)
      const abortCmds = sendSpy.mock.calls
        .map((c: unknown[]) => c[0])
        .filter((c): c is AbortMultipartUploadCommand => c instanceof AbortMultipartUploadCommand)
      expect(abortCmds).toHaveLength(1)

      // Race with different file_name on a second project: one wins (201), the other gets 409 and aborts its orphan S3 upload
      const project2 = createProject({
        name: `Proj MP Race ${Date.now()}`,
        key: `PMPR${Date.now().toString().slice(-4)}`,
      })
      const backupKey2 = createBackupKey(project2.id, 'Key MP Race').key
      const job2 = createJob({
        project_id: project2.id,
        storage_target_id: s3TargetId,
        status: 'triggered',
        triggered_by: 'manual',
      })
      sendSpy.mockClear()

      const [d1, d2] = await Promise.all([
        request(app)
          .post(`/api/backup-jobs/${job2.id}/multipart-uploads`)
          .set('Authorization', `Bearer ${backupKey2}`)
          .send({ file_name: 'first.tar.gz' }),
        request(app)
          .post(`/api/backup-jobs/${job2.id}/multipart-uploads`)
          .set('Authorization', `Bearer ${backupKey2}`)
          .send({ file_name: 'second.tar.gz' }),
      ])

      expect([d1.status, d2.status].sort()).toEqual([201, 409])
      const abortCmds2 = sendSpy.mock.calls
        .map((c: unknown[]) => c[0])
        .filter((c): c is AbortMultipartUploadCommand => c instanceof AbortMultipartUploadCommand)
      expect(abortCmds2).toHaveLength(1)
    })
  })
})
