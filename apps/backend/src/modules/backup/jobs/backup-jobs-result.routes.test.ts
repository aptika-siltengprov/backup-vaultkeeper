import { describe, it, expect, beforeEach } from 'vitest'
import request from 'supertest'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { createBackupKey } from '../backup-keys/backup-keys.store.js'
import { createStorageTarget } from '../storage-targets/storage-targets.store.js'

const app = await buildApp()

describe('POST /api/backup-jobs/:id/result', () => {
  let projectId: number
  let backupKey: string
  let targetId: number

  beforeEach(() => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const now = new Date().toISOString()
    const p1 = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`Proj R ${suffix}`, `PR-${suffix}`, now, now)
    projectId = Number(p1.lastInsertRowid)

    backupKey = createBackupKey(projectId, 'test-key').key

    targetId = createStorageTarget({
      name: `local-r-${suffix}`,
      type: 'local',
      status: 'active',
      local_path: '/tmp/backups',
    }).id
  })

  function insertInProgressJob(id: string): void {
    const now = new Date().toISOString()
    const lease = new Date(Date.now() + 3600_000).toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, status, triggered_by, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'in_progress', 'manual', ?, ?, ?, ?, ?)`,
    ).run(id, projectId, projectId, targetId, now, now, lease, now, now)
  }

  it.each(['../evil.tar.gz', 'sub/dir/backup.tar.gz', 'sub\\backup.tar.gz', '..', '.', 'a/b'])(
    'rejects non-basename file_name %s with 400',
    async (badName) => {
      const jobId = `job-bad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      insertInProgressJob(jobId)

      const res = await request(app)
        .post(`/api/backup-jobs/${jobId}/result`)
        .set('Authorization', `Bearer ${backupKey}`)
        .send({
          status: 'success',
          bytes_uploaded: 123,
          file_name: badName,
        })

      expect(res.status).toBe(400)
    },
  )

  it('records canonical file_path = <project_id>/<job_id>/<file_name> server-side', async () => {
    const jobId = `job-good-${Date.now()}`
    insertInProgressJob(jobId)

    const res = await request(app)
      .post(`/api/backup-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${backupKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 1024,
        file_name: 'backup-2026.tar.gz',
        file_path: 'attacker/override/evil.tar.gz',
      })

    expect(res.status).toBe(200)
    expect(res.body.file_name).toBe('backup-2026.tar.gz')
    expect(res.body.file_path).toBe(`${projectId}/${jobId}/backup-2026.tar.gz`)
  })
})
