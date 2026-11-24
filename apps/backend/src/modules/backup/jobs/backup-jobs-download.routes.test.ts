import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'

vi.mock('../../../platform/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../platform/index.js')>()
  return {
    ...actual,
    requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  }
})
import { S3Client } from '@aws-sdk/client-s3'
import request from 'supertest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createStorageTarget } from '../storage-targets/storage-targets.store.js'
import { auth } from '../../../platform/index.js'

const app = await buildApp()

describe('GET /api/backup-jobs/:id/download', () => {
  let rootDir: string
  let projectId: number
  let otherProjectId: number
  let targetId: number

  beforeEach(() => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue({
      user: { id: 'owner-1', email: 'owner@test.local', name: 'Owner', role: 'owner' },
      session: { id: 'sess-1', userId: 'owner-1', expiresAt: new Date(Date.now() + 3600_000) },
    } as never)

    rootDir = mkdtempSync(join(tmpdir(), 'backup-dl-'))
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const now = new Date().toISOString()

    projectId = Number(
      db
        .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
        .run(`Proj DL ${suffix}`, `PDL-${suffix}`, now, now).lastInsertRowid,
    )
    otherProjectId = Number(
      db
        .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
        .run(`Proj Other ${suffix}`, `PDO-${suffix}`, now, now).lastInsertRowid,
    )

    targetId = createStorageTarget({
      name: `local-dl-${suffix}`,
      type: 'local',
      status: 'active',
      local_path: rootDir,
    }).id
  })

  afterEach(() => {
    rmSync(rootDir, { recursive: true, force: true })
  })

  function insertJob(id: string, pId: number, fileName: string, filePath: string): void {
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, status, triggered_by, triggered_at, completed_at, file_name, file_path, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'success', 'manual', ?, ?, ?, ?, ?, ?)`,
    ).run(id, pId, pId, targetId, now, now, fileName, filePath, now, now)
  }

  it('rejects download when file_path is outside <project_id>/<job_id>/', async () => {
    const jobId = `job-cross-dl-${Date.now()}`
    const otherJobId = `job-other-${Date.now()}`
    const otherDir = join(rootDir, String(otherProjectId), otherJobId)
    mkdirSync(otherDir, { recursive: true })
    writeFileSync(join(otherDir, 'secret.tar.gz'), 'secret')

    insertJob(jobId, projectId, 'secret.tar.gz', `${otherProjectId}/${otherJobId}/secret.tar.gz`)

    const res = await request(app).get(`/api/backup-jobs/${jobId}/download`)
    expect(res.status).toBe(403)
  })

  it('sanitizes Content-Disposition filename header', async () => {
    const jobId = `job-hdr-${Date.now()}`
    const jobDir = join(rootDir, String(projectId), jobId)
    mkdirSync(jobDir, { recursive: true })
    const fileName = 'evil";\r\nX-Injected: true.tar.gz'
    // Write a valid file on disk and store a dirty file_name in DB
    writeFileSync(join(jobDir, 'backup.tar.gz'), 'ok-data')
    insertJob(jobId, projectId, fileName, `${projectId}/${jobId}/backup.tar.gz`)

    const res = await request(app).get(`/api/backup-jobs/${jobId}/download`)
    expect(res.status).toBe(200)
    const cd = res.headers['content-disposition'] as string
    expect(cd).toBeDefined()
    expect(cd).not.toMatch(/[\r\n]/)
    expect(cd).toMatch(/^attachment; filename="[^"]+"$/)
  })

  it('maps S3 NoSuchKey error to 404 Not Found', async () => {
    const s3Target = createStorageTarget({
      name: `s3-dl-${Date.now()}`,
      type: 's3',
      s3_bucket: 'my-bucket',
      s3_region: 'us-east-1',
      s3_endpoint: 'https://s3.example.com',
      s3_access_key: 'ak',
      s3_secret_key: 'sk',
    })
    const jobId = `job-s3-404-${Date.now()}`
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, status, triggered_by, triggered_at, created_at, updated_at, file_name, file_path)
       VALUES (?, ?, ?, 'success', 'manual', ?, ?, ?, 'missing.tar.gz', ?)`,
    ).run(jobId, projectId, s3Target.id, now, now, now, `${projectId}/${jobId}/missing.tar.gz`)

    vi.spyOn(S3Client.prototype, 'send').mockRejectedValueOnce(
      Object.assign(new Error('The specified key does not exist.'), {
        name: 'NoSuchKey',
        $metadata: { httpStatusCode: 404 },
      }),
    )

    const res = await request(app).get(`/api/backup-jobs/${jobId}/download`)
    expect(res.status).toBe(404)
  })

  it('destroys S3 stream and client when stream errors mid-transfer', async () => {
    const { PassThrough } = await import('node:stream')
    const s3Target = createStorageTarget({
      name: `s3-dl-err-${Date.now()}`,
      type: 's3',
      s3_bucket: 'my-bucket',
      s3_region: 'us-east-1',
      s3_endpoint: 'https://s3.example.com',
      s3_access_key: 'ak',
      s3_secret_key: 'sk',
    })
    const jobId = `job-s3-miderr-${Date.now()}`
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, status, triggered_by, triggered_at, created_at, updated_at, file_name, file_path)
       VALUES (?, ?, ?, 'success', 'manual', ?, ?, ?, 'broken.tar.gz', ?)`,
    ).run(jobId, projectId, s3Target.id, now, now, now, `${projectId}/${jobId}/broken.tar.gz`)

    const bodyStream = new PassThrough()
    const destroySpy = vi.spyOn(S3Client.prototype, 'destroy')
    vi.spyOn(S3Client.prototype, 'send').mockResolvedValueOnce({
      Body: bodyStream,
      ContentType: 'application/octet-stream',
    } as never)

    setTimeout(() => {
      bodyStream.write(Buffer.from('partial'))
      bodyStream.destroy(new Error('S3 socket reset'))
    }, 10)

    await expect(request(app).get(`/api/backup-jobs/${jobId}/download`)).rejects.toThrow()
    expect(destroySpy).toHaveBeenCalled()
  })
})
