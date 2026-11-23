import { describe, it, expect, beforeEach, vi } from 'vitest'
import request from 'supertest'
import { S3Client, CreateMultipartUploadCommand } from '@aws-sdk/client-s3'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'
import { createStorageTarget } from '../storage-targets/storage-targets.store.js'
import { createJob } from './backup-jobs.store.js'

const app = await buildApp()

describe('Backup job S3 multipart upload guards', () => {
  let projectId: number
  let otherProjectId: number
  let backupKey: string
  let otherBackupKey: string
  let s3TargetId: number
  let localTargetId: number

  beforeEach(() => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const now = new Date().toISOString()

    const p1 = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`Proj G1 ${suffix}`, `PG1-${suffix}`, now, now)
    projectId = Number(p1.lastInsertRowid)

    const p2 = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`Proj G2 ${suffix}`, `PG2-${suffix}`, now, now)
    otherProjectId = Number(p2.lastInsertRowid)

    backupKey = createBackupKey(projectId, 'Key A').key
    otherBackupKey = createBackupKey(otherProjectId, 'Key B').key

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

    vi.spyOn(S3Client.prototype, 'send').mockImplementation((async (command: unknown) => {
      if (command instanceof CreateMultipartUploadCommand) {
        return { UploadId: 's3-upload-guard' }
      }
      return {}
    }) as never)
  })

  it('rejects invalid file_name, non-S3 target, inactive target, cross-project, missing job, and terminal/expired job', async () => {
    const s3Job = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })

    // 400 invalid file_name
    for (const badName of ['../evil.tar', 'sub/dir.tar', '.', '..']) {
      const res = await request(app)
        .post(`/api/backup-jobs/${s3Job.id}/multipart-uploads`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ file_name: badName })
      expect(res.status).toBe(400)
    }

    // 403 cross-project
    const crossRes = await request(app)
      .post(`/api/backup-jobs/${s3Job.id}/multipart-uploads`)
      .set('Authorization', `Bearer ${otherBackupKey}`)
      .send({ file_name: 'a.tar' })
    expect(crossRes.status).toBe(403)

    // 404 missing job
    const missingRes = await request(app)
      .post('/api/backup-jobs/nonexistent-job/multipart-uploads')
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar' })
    expect(missingRes.status).toBe(404)

    // Complete s3Job so we can create subsequent active jobs on the same project
    db.prepare("UPDATE backup_jobs SET status = 'success' WHERE id = ?").run(s3Job.id)

    // 409 terminal job
    const termRes = await request(app)
      .post(`/api/backup-jobs/${s3Job.id}/multipart-uploads`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar' })
    expect(termRes.status).toBe(409)

    // 400 non-S3 target
    const localJob = createJob({
      project_id: projectId,
      storage_target_id: localTargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })
    const localRes = await request(app)
      .post(`/api/backup-jobs/${localJob.id}/multipart-uploads`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar' })
    expect(localRes.status).toBe(400)
    db.prepare("UPDATE backup_jobs SET status = 'failed' WHERE id = ?").run(localJob.id)

    // 403 inactive target
    const inactiveJob = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })
    db.prepare("UPDATE storage_targets SET status = 'inactive' WHERE id = ?").run(s3TargetId)
    const inactiveRes = await request(app)
      .post(`/api/backup-jobs/${inactiveJob.id}/multipart-uploads`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar' })
    expect(inactiveRes.status).toBe(403)
    db.prepare("UPDATE storage_targets SET status = 'active' WHERE id = ?").run(s3TargetId)
    db.prepare("UPDATE backup_jobs SET status = 'failed' WHERE id = ?").run(inactiveJob.id)

    // 409 lease-expired job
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
    const expRes = await request(app)
      .post(`/api/backup-jobs/${expiredJob.id}/multipart-uploads`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar' })
    expect(expRes.status).toBe(409)
  })

  it('rejects invalid part_numbers, invalid complete parts, missing upload, and cross-job upload access', async () => {
    const job1 = createJob({
      project_id: projectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })
    const otherJob = createJob({
      project_id: otherProjectId,
      storage_target_id: s3TargetId,
      status: 'triggered',
      triggered_by: 'manual',
    })

    const initRes = await request(app)
      .post(`/api/backup-jobs/${job1.id}/multipart-uploads`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ file_name: 'a.tar' })
    const uploadId = initRes.body.upload_id as string

    // 400 invalid part_numbers
    for (const badParts of [
      [],
      [0],
      [10001],
      [1.5],
      [1, 1],
      Array.from({ length: 101 }, (_, i) => i + 1),
    ]) {
      const res = await request(app)
        .post(`/api/backup-jobs/${job1.id}/multipart-uploads/${uploadId}/parts`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ part_numbers: badParts })
      expect(res.status).toBe(400)
    }

    // 400 invalid complete parts
    for (const badComplete of [
      [],
      [{ part_number: 1, etag: '' }],
      [
        { part_number: 1, etag: 'e1' },
        { part_number: 1, etag: 'e2' },
      ],
    ]) {
      const res = await request(app)
        .post(`/api/backup-jobs/${job1.id}/multipart-uploads/${uploadId}/complete`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({ parts: badComplete })
      expect(res.status).toBe(400)
    }

    // 404 missing upload or upload belonging to another job
    const missingUpload = await request(app)
      .post(`/api/backup-jobs/${job1.id}/multipart-uploads/missing-id/parts`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({ part_numbers: [1] })
    expect(missingUpload.status).toBe(404)

    const wrongJobUpload = await request(app)
      .post(`/api/backup-jobs/${otherJob.id}/multipart-uploads/${uploadId}/abort`)
      .set('Authorization', `Bearer ${otherBackupKey}`)
    expect(wrongJobUpload.status).toBe(404)

    // 403 cross-project on parts/complete/abort
    for (const suffix of ['parts', 'complete', 'abort']) {
      const body =
        suffix === 'parts'
          ? { part_numbers: [1] }
          : suffix === 'complete'
            ? { parts: [{ part_number: 1, etag: 'e1' }] }
            : {}
      const res = await request(app)
        .post(`/api/backup-jobs/${job1.id}/multipart-uploads/${uploadId}/${suffix}`)
        .set('Authorization', `Bearer ${otherBackupKey}`)
        .send(body)
      expect(res.status).toBe(403)
    }
  })
})
