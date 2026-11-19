import { describe, it, expect, vi, beforeEach } from 'vitest'
import { db } from '../../../db.js'

const mockStat = vi.fn()

vi.mock('../storage-drivers/index.js', () => ({
  getStorageDriver: () => ({
    stat: mockStat,
  }),
}))

const { scheduleVerification } = await import('./backup-verification.service.js')

describe('scheduleVerification', () => {
  beforeEach(() => {
    mockStat.mockReset()
    mockStat.mockResolvedValue({ size: 1234 })
  })

  it('verifies latest successful backup job by project_id even when app_id is null', async () => {
    const now = new Date().toISOString()
    const projRes = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('Verify Proj', 'VFP', now, now)
    const projectId = Number(projRes.lastInsertRowid)

    const targetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run('Verify Target', 'local', now, now)
    const targetId = Number(targetRes.lastInsertRowid)

    const jobId = 'job-verify-null-app-1'
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, file_name, file_path, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'success', ?, 'backup.tar.gz', 'backups/backup.tar.gz', ?, ?)`,
    ).run(jobId, projectId, targetId, now, now, now)

    try {
      const results = await scheduleVerification(projectId)
      expect(results).toHaveLength(1)
      expect(results[0].backup_job_id).toBe(jobId)
      expect(results[0].status).toBe('success')
    } finally {
      db.prepare('DELETE FROM backup_file_verifications WHERE backup_job_id = ?').run(jobId)
      db.prepare('DELETE FROM backup_jobs WHERE id = ?').run(jobId)
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    }
  })

  it('excludes archived projects from scheduled verification', async () => {
    const now = new Date().toISOString()
    const projRes = db
      .prepare(
        'INSERT INTO projects (name, key, archived_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('Archived Verify Proj', 'AVP', now, now, now)
    const projectId = Number(projRes.lastInsertRowid)

    const targetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run('Archived Verify Target', 'local', now, now)
    const targetId = Number(targetRes.lastInsertRowid)

    const jobId = 'job-verify-archived-1'
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, file_name, file_path, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'success', ?, 'backup.tar.gz', 'backups/backup.tar.gz', ?, ?)`,
    ).run(jobId, projectId, targetId, now, now, now)

    try {
      const results = await scheduleVerification(projectId)
      expect(results).toEqual([])
      expect(mockStat).not.toHaveBeenCalled()
    } finally {
      db.prepare('DELETE FROM backup_file_verifications WHERE backup_job_id = ?').run(jobId)
      db.prepare('DELETE FROM backup_jobs WHERE id = ?').run(jobId)
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    }
  })
})
