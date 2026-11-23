import { describe, it, expect, vi, beforeEach } from 'vitest'
import { db } from '../../../db.js'
import { logger } from '../../../utils/logger.js'
import { StorageInfrastructureError } from '../storage-drivers/types.js'

const mockStat = vi.fn()

vi.mock('../storage-drivers/index.js', () => ({
  getStorageDriver: () => ({
    stat: mockStat,
  }),
}))

const { scheduleVerification, verifyBackupFile } = await import('./backup-verification.service.js')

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

  it('verifies S3 backup job sha256 and fails on checksum mismatch', async () => {
    const now = new Date().toISOString()
    const projRes = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('Verify S3 Proj', 'VSP', now, now)
    const projectId = Number(projRes.lastInsertRowid)

    const targetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, s3_bucket, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('Verify S3 Target', 's3', 'test-bucket', now, now)
    const targetId = Number(targetRes.lastInsertRowid)

    const jobId = 'job-verify-s3-mismatch-1'
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, file_name, file_path, bytes_uploaded, sha256, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'success', ?, 'backup.tar.gz', 'backups/backup.tar.gz', 1234, ?, ?, ?)`,
    ).run(jobId, projectId, targetId, now, 'a'.repeat(64), now, now)

    mockStat.mockResolvedValue({ size: 1234, sha256: 'b'.repeat(64) })

    try {
      const result = await verifyBackupFile(jobId, 'user')
      expect(mockStat).toHaveBeenCalledWith('backups/backup.tar.gz', { computeSha256: true })
      expect(result.status).toBe('failed')
      expect(result.error_message).toMatch(/checksum mismatch/i)
    } finally {
      db.prepare('DELETE FROM backup_file_verifications WHERE backup_job_id = ?').run(jobId)
      db.prepare('DELETE FROM backup_jobs WHERE id = ?').run(jobId)
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    }
  })

  it('verifies legacy sha256 = NULL success backup job by existence and size', async () => {
    const now = new Date().toISOString()
    const projRes = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('Verify Legacy Proj', 'VLP', now, now)
    const projectId = Number(projRes.lastInsertRowid)

    const targetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, s3_bucket, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('Verify Legacy S3 Target', 's3', 'test-bucket', now, now)
    const targetId = Number(targetRes.lastInsertRowid)

    const jobId = 'job-verify-legacy-null-1'
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, file_name, file_path, bytes_uploaded, sha256, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'success', ?, 'backup.tar.gz', 'backups/backup.tar.gz', 1234, NULL, ?, ?)`,
    ).run(jobId, projectId, targetId, now, now, now)

    mockStat.mockResolvedValue({ size: 1234 })

    try {
      const result = await verifyBackupFile(jobId, 'user')
      expect(mockStat).toHaveBeenCalledWith('backups/backup.tar.gz', { computeSha256: false })
      expect(result.status).toBe('success')
    } finally {
      db.prepare('DELETE FROM backup_file_verifications WHERE backup_job_id = ?').run(jobId)
      db.prepare('DELETE FROM backup_jobs WHERE id = ?').run(jobId)
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    }
  })

  it('aborts scheduleVerification on 503 storage error without recording failed rows or cascading', async () => {
    const now = new Date().toISOString()
    const earlier = new Date(Date.now() - 60_000).toISOString()
    const projRes = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('Verify 503 Proj', 'V503P', now, now)
    const projectId = Number(projRes.lastInsertRowid)

    const targetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, s3_bucket, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('Verify 503 S3 Target', 's3', 'test-bucket', now, now)
    const targetId = Number(targetRes.lastInsertRowid)

    const latestJobId = 'job-verify-503-latest'
    const olderJobId = 'job-verify-503-older'
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, file_name, file_path, bytes_uploaded, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'success', ?, 'latest.tar.gz', 'backups/latest.tar.gz', 1234, ?, ?)`,
    ).run(latestJobId, projectId, targetId, now, now, now)
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, file_name, file_path, bytes_uploaded, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'success', ?, 'older.tar.gz', 'backups/older.tar.gz', 1234, ?, ?)`,
    ).run(olderJobId, projectId, targetId, earlier, earlier, earlier)

    mockStat.mockRejectedValue(new StorageInfrastructureError('S3 upstream 503'))
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => logger)

    try {
      const results = await scheduleVerification(projectId)
      expect(results).toEqual([])
      expect(mockStat).toHaveBeenCalledTimes(1)
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Scheduled verification aborted'),
        projectId,
        latestJobId,
        expect.stringContaining('S3 upstream 503'),
      )

      const rows = db
        .prepare('SELECT id FROM backup_file_verifications WHERE backup_job_id IN (?, ?)')
        .all(latestJobId, olderJobId)
      expect(rows).toEqual([])
    } finally {
      db.prepare('DELETE FROM backup_file_verifications WHERE backup_job_id IN (?, ?)').run(
        latestJobId,
        olderJobId,
      )
      db.prepare('DELETE FROM backup_jobs WHERE id IN (?, ?)').run(latestJobId, olderJobId)
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    }
  })

  it('allows manual verifyBackupFile on soft-deleted targets, while scheduleVerification skips them', async () => {
    const now = new Date().toISOString()
    const earlier = new Date(Date.now() - 60_000).toISOString()
    const projRes = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('Verify SoftDel Proj', 'VSDP', now, now)
    const projectId = Number(projRes.lastInsertRowid)

    const deletedTargetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, status, deleted_at, s3_bucket, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run('Deleted S3 Target', 's3', 'inactive', now, 'deleted-bucket', now, now)
    const deletedTargetId = Number(deletedTargetRes.lastInsertRowid)

    const activeTargetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, status, s3_bucket, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run('Active S3 Target', 's3', 'active', 'active-bucket', now, now)
    const activeTargetId = Number(activeTargetRes.lastInsertRowid)

    const deletedTargetJobId = 'job-verify-deleted-target'
    const activeTargetJobId = 'job-verify-active-target'
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, file_name, file_path, bytes_uploaded, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'success', ?, 'del.tar.gz', 'backups/del.tar.gz', 1234, ?, ?)`,
    ).run(deletedTargetJobId, projectId, deletedTargetId, now, now, now)
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, file_name, file_path, bytes_uploaded, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'success', ?, 'act.tar.gz', 'backups/act.tar.gz', 1234, ?, ?)`,
    ).run(activeTargetJobId, projectId, activeTargetId, earlier, earlier, earlier)

    mockStat.mockResolvedValue({ size: 1234 })

    try {
      const manualResult = await verifyBackupFile(deletedTargetJobId, 'user')
      expect(manualResult.status).toBe('success')

      const scheduledResults = await scheduleVerification(projectId)
      expect(scheduledResults).toHaveLength(1)
      expect(scheduledResults[0].backup_job_id).toBe(activeTargetJobId)
      expect(scheduledResults[0].status).toBe('success')
    } finally {
      db.prepare('DELETE FROM backup_file_verifications WHERE backup_job_id IN (?, ?)').run(
        deletedTargetJobId,
        activeTargetJobId,
      )
      db.prepare('DELETE FROM backup_jobs WHERE id IN (?, ?)').run(
        deletedTargetJobId,
        activeTargetJobId,
      )
      db.prepare('DELETE FROM storage_targets WHERE id IN (?, ?)').run(
        deletedTargetId,
        activeTargetId,
      )
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    }
  })
})
