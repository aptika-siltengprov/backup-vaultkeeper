import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'

const sendTriggerMock = vi.fn()
vi.mock('../apps/trigger-sender.js', () => ({
  sendTrigger: sendTriggerMock,
}))

const { buildApp } = await import('../../../test-utils/build-app.js')
const { db } = await import('../../../db.js')
const { triggerProjectBackup } = await import('./backup-jobs.trigger.js')
const { createJob, updateStatus } = await import('./backup-jobs.store.js')

describe('Backup Trigger Concurrency Conflict (ADR-0011)', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `test-trigger-conflict-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'API User',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    sendTriggerMock.mockReset()
    db.prepare('DELETE FROM backup_jobs').run()
    db.prepare('DELETE FROM backup_keys').run()
    db.prepare('DELETE FROM storage_targets').run()
    db.prepare('DELETE FROM projects').run()
  })

  async function setupProjectAndTarget() {
    const targetRes = await request(app)
      .post('/api/storage-targets')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Local', type: 'local', local_path: '/tmp/backups' })
    expect(targetRes.status).toBe(201)

    const projRes = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({
        name: 'Conflict App',
        key: 'CNF',
        url: 'https://example.com/backup',
        default_storage_target_id: targetRes.body.id,
      })
    expect(projRes.status).toBe(201)

    return { projectId: projRes.body.id as number, targetId: targetRes.body.id as number }
  }

  it('records a rejected Backup Job with failure_reason=concurrency_conflict when scheduled trigger hits active job', async () => {
    const { projectId, targetId } = await setupProjectAndTarget()

    const activeJob = createJob({
      id: 'bk_active_123',
      project_id: projectId,
      storage_target_id: targetId,
      triggered_by: 'manual',
      status: 'in_progress',
    })

    const rejectedJob = await triggerProjectBackup(projectId, {
      mode: 'scheduled',
      storageTargetId: targetId,
    })

    expect(sendTriggerMock).not.toHaveBeenCalled()
    expect(rejectedJob.status).toBe('rejected')
    expect(rejectedJob.triggered_by).toBe('scheduled')
    expect(rejectedJob.failure_reason).toBe('concurrency_conflict')
    expect(rejectedJob.completed_at).not.toBeNull()
    expect(rejectedJob.error_message).toContain(activeJob.id)

    const rows = db
      .prepare(
        'SELECT id, status, failure_reason, triggered_by FROM backup_jobs WHERE project_id = ?',
      )
      .all(projectId) as Array<{
      id: string
      status: string
      failure_reason: string | null
      triggered_by: string
    }>
    expect(rows).toHaveLength(2)
    expect(rows.find((r) => r.id === rejectedJob.id)).toMatchObject({
      status: 'rejected',
      failure_reason: 'concurrency_conflict',
      triggered_by: 'scheduled',
    })
  })

  it('returns 409 Conflict with job_id and inserts no rejected row when manual trigger hits active job', async () => {
    const { projectId, targetId } = await setupProjectAndTarget()

    const activeJob = createJob({
      id: 'bk_active_456',
      project_id: projectId,
      storage_target_id: targetId,
      triggered_by: 'scheduled',
      status: 'triggered',
    })

    const res = await request(app)
      .post(`/api/projects/${projectId}/trigger`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ storage_target_id: targetId })

    expect(res.status).toBe(409)
    expect(res.body.details?.job_id ?? res.body.job_id).toBe(activeJob.id)
    expect(sendTriggerMock).not.toHaveBeenCalled()

    const rows = db
      .prepare('SELECT id, status FROM backup_jobs WHERE project_id = ?')
      .all(projectId) as Array<{ id: string; status: string }>
    expect(rows).toHaveLength(1)
    expect(rows[0].id).toBe(activeJob.id)
  })

  it('does not crash or overwrite status when sendTrigger fails after job transitioned to in_progress', async () => {
    const { projectId, targetId } = await setupProjectAndTarget()

    sendTriggerMock.mockImplementationOnce(async (_url: string, _token: string, jobId: string) => {
      updateStatus(jobId, 'in_progress', { started_at: new Date().toISOString() })
      return { success: false, error: 'App unreachable: The operation was aborted due to timeout' }
    })

    const res = await request(app)
      .post('/api/backup-jobs/trigger')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ app_id: projectId, storage_target_id: targetId })

    expect(res.status).toBe(201)
    expect(res.body.status).toBe('in_progress')
  })

  it('does not crash or overwrite cancellation when sendTrigger fails after job was cancelled', async () => {
    const { projectId, targetId } = await setupProjectAndTarget()

    sendTriggerMock.mockImplementationOnce(async (_url: string, _token: string, jobId: string) => {
      updateStatus(jobId, 'rejected', {
        error_message: 'Cancelled by user',
        failure_reason: 'cancelled',
        completed_at: new Date().toISOString(),
      })
      return { success: false, error: 'App unreachable: timeout' }
    })

    const job = await triggerProjectBackup(projectId, {
      mode: 'manual',
      storageTargetId: targetId,
    })

    expect(job.status).toBe('rejected')
    expect(job.failure_reason).toBe('cancelled')
    expect(job.error_message).toBe('Cancelled by user')
  })
})
