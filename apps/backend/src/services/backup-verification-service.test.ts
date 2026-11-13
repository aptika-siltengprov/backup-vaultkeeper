import { describe, it, expect, beforeEach, vi } from 'vitest'
import { db } from '../db.js'
import { createApp } from './apps-service.js'
import { createStorageTarget } from './storage-targets-service.js'
import { createJob } from './backup-jobs-service.js'

// Mock fs/promises
const mockStat = vi.fn()
vi.mock(import('node:fs/promises'), () => ({
  stat: (...args: any[]) => mockStat(...args),
}))

// Mock S3Client
const mockSend = vi.fn()
vi.mock(import('@aws-sdk/client-s3'), () => {
  return {
    S3Client: class {
      send = mockSend
      destroy = vi.fn()
    },
    HeadObjectCommand: class {
      constructor(public params: any) {}
    },
  } as any
})

// Mock ssh2
const mockState = {
  shouldFail: false,
  size: 500,
}
vi.mock(import('ssh2'), async () => {
  const { EventEmitter } = await import('node:events')
  class MockClient extends EventEmitter {
    connect() {
      process.nextTick(() => this.emit('ready'))
    }
    sftp(callback: (err: any, sftp: any) => void) {
      process.nextTick(() => {
        const sftpMock = {
          stat: (_path: string, statCallback: (err: any, stats?: any) => void) => {
            process.nextTick(() => {
              if (mockState.shouldFail) {
                statCallback(new Error('SFTP file not found'))
              } else {
                statCallback(null, { size: mockState.size })
              }
            })
          },
        }
        callback(null, sftpMock)
      })
    }
    end() {}
  }
  return { Client: MockClient } as any
})

import { logger } from '../utils/logger.js'
import {
  verifyBackupFile,
  getVerificationsForJob,
  scheduleVerification,
} from './backup-verification-service.js'

describe('Backup File Verification Service', () => {
  let appId: number
  let localTargetId: number
  let s3TargetId: number
  let sftpTargetId: number

  beforeEach(() => {
    db.prepare('DELETE FROM backup_file_verifications').run()
    db.prepare('DELETE FROM backup_jobs').run()
    db.prepare('DELETE FROM apps').run()
    db.prepare('DELETE FROM storage_targets').run()

    // Create App
    const app = createApp({
      name: 'Verify Test App',
      url: 'http://localhost:3000',
      status: 'active',
    })
    appId = app.id

    // Create Local Target
    const local = createStorageTarget({
      name: 'Local Target',
      type: 'local',
      local_path: '/tmp/test-local-verify',
    })
    localTargetId = local.id

    // Create S3 Target
    const s3 = createStorageTarget({
      name: 'S3 Target',
      type: 's3',
      s3_endpoint: 'http://s3.localhost',
      s3_bucket: 'my-bucket',
      s3_access_key: 'access',
      s3_secret_key: 'secret',
    })
    s3TargetId = s3.id

    // Create SFTP Target
    const sftp = createStorageTarget({
      name: 'SFTP Target',
      type: 'sftp',
      sftp_host: 'localhost',
      sftp_port: 22,
      sftp_username: 'sftp-user',
      sftp_password: 'sftp-password',
      sftp_path: '/backups',
    })
    sftpTargetId = sftp.id

    mockStat.mockReset()
    mockSend.mockReset()
    mockState.shouldFail = false
    mockState.size = 500
  })

  it('throws 404 for nonexistent job ID', async () => {
    await expect(verifyBackupFile('bk_nonexistent', 'user')).rejects.toThrowError(
      'Backup job not found',
    )
  })

  it('throws 400 for non-successful backup job', async () => {
    const job = createJob({
      app_id: appId,
      storage_target_id: localTargetId,
      triggered_by: 'manual',
      status: 'in_progress',
    })
    await expect(verifyBackupFile(job.id, 'user')).rejects.toThrowError(
      'Only successful backup jobs can be verified',
    )
  })

  it('throws 400 if backup job has no file path', async () => {
    const job = createJob({
      app_id: appId,
      storage_target_id: localTargetId,
      triggered_by: 'manual',
      status: 'success',
    })
    await expect(verifyBackupFile(job.id, 'user')).rejects.toThrowError(
      'Backup job has no file path recorded',
    )
  })

  describe('Local Verification', () => {
    it('creates a success verification record when file exists and size matches', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'backup-123.tar.gz',
      })

      mockStat.mockResolvedValueOnce({ size: 1000 })

      const res = await verifyBackupFile(job.id, 'user')
      expect(res.status).toBe('success')
      expect(res.file_size_on_target).toBe(1000)
      expect(res.error_message).toBeNull()
      expect(res.verified_by).toBe('user')

      const history = getVerificationsForJob(job.id)
      expect(history).toHaveLength(1)
      expect(history[0].status).toBe('success')
    })

    it('creates a failed verification record when file size mismatches', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'backup-123.tar.gz',
      })

      mockStat.mockResolvedValueOnce({ size: 850 })

      const res = await verifyBackupFile(job.id, 'system')
      expect(res.status).toBe('failed')
      expect(res.file_size_on_target).toBe(850)
      expect(res.error_message).toContain('Size mismatch: expected 1000 bytes, found 850 bytes')
      expect(res.verified_by).toBe('system')
    })

    it('creates a failed verification record when file stats throws error', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'backup-123.tar.gz',
      })

      mockStat.mockRejectedValueOnce(new Error('ENOENT: no such file or directory'))

      const res = await verifyBackupFile(job.id, 'user')
      expect(res.status).toBe('failed')
      expect(res.error_message).toContain('ENOENT')
      expect(res.file_size_on_target).toBeNull()
    })
  })

  describe('S3 Verification', () => {
    it('succeeds when S3 HeadObject returns matching size', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: s3TargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 5000,
        file_path: 'subfolder/backup.zip',
      })

      mockSend.mockResolvedValueOnce({ ContentLength: 5000 })

      const res = await verifyBackupFile(job.id, 'user')
      expect(res.status).toBe('success')
      expect(res.file_size_on_target).toBe(5000)
    })

    it('fails when S3 client throws error', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: s3TargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 5000,
        file_path: 'subfolder/backup.zip',
      })

      mockSend.mockRejectedValueOnce(new Error('Access Denied'))

      const res = await verifyBackupFile(job.id, 'user')
      expect(res.status).toBe('failed')
      expect(res.error_message).toBe('Access Denied')
      expect(res.file_size_on_target).toBeNull()
    })
  })

  describe('SFTP Verification', () => {
    it('succeeds when SFTP stat returns matching size', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: sftpTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 500,
        file_path: 'backup.tgz',
      })

      const res = await verifyBackupFile(job.id, 'user')
      expect(res.status).toBe('success')
      expect(res.file_size_on_target).toBe(500)
    })

    it('fails when SFTP stat fails', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: sftpTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 500,
        file_path: 'backup.tgz',
      })

      mockState.shouldFail = true

      const res = await verifyBackupFile(job.id, 'user')
      expect(res.status).toBe('failed')
      expect(res.error_message).toContain('SFTP file not found')
    })
  })

  describe('scheduleVerification', () => {
    it('verifies the latest successful backup job', async () => {
      createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'schedule-verify-job1.tar.gz',
        triggered_at: '2026-06-21T10:00:00.000Z',
      })
      createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'schedule-verify-job2.tar.gz',
        triggered_at: '2026-06-21T11:00:00.000Z',
      })
      const job3 = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'schedule-verify-job3.tar.gz',
        triggered_at: '2026-06-21T12:00:00.000Z',
      })

      mockStat.mockResolvedValue({ size: 1000 })

      const results = await scheduleVerification(appId)

      expect(results).toHaveLength(1)
      expect(results[0].backup_job_id).toBe(job3.id)
      expect(results[0].status).toBe('success')
      expect(results[0].verified_by).toBe('system')
    })

    it('falls back to preceding successful jobs when the latest fails', async () => {
      createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'fallback-job1.tar.gz',
        triggered_at: '2026-06-21T10:00:00.000Z',
      })
      const job2 = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'fallback-job2.tar.gz',
        triggered_at: '2026-06-21T11:00:00.000Z',
      })
      const job3 = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'fallback-job3.tar.gz',
        triggered_at: '2026-06-21T12:00:00.000Z',
      })

      mockStat
        .mockRejectedValueOnce(new Error('File not found')) // job3 fails
        .mockResolvedValueOnce({ size: 1000 }) // job2 succeeds

      const results = await scheduleVerification(appId)

      expect(results).toHaveLength(2)
      expect(results[0].backup_job_id).toBe(job3.id)
      expect(results[0].status).toBe('failed')
      expect(results[1].backup_job_id).toBe(job2.id)
      expect(results[1].status).toBe('success')
    })

    it('stops after N=3 failed attempts and does not check older jobs', async () => {
      createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'limit-job1.tar.gz',
        triggered_at: '2026-06-21T09:00:00.000Z',
      })
      const job2 = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'limit-job2.tar.gz',
        triggered_at: '2026-06-21T10:00:00.000Z',
      })
      const job3 = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'limit-job3.tar.gz',
        triggered_at: '2026-06-21T11:00:00.000Z',
      })
      const job4 = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'limit-job4.tar.gz',
        triggered_at: '2026-06-21T12:00:00.000Z',
      })

      mockStat.mockRejectedValue(new Error('File not found'))

      const results = await scheduleVerification(appId)

      expect(results).toHaveLength(3)
      expect(results[0].backup_job_id).toBe(job4.id)
      expect(results[1].backup_job_id).toBe(job3.id)
      expect(results[2].backup_job_id).toBe(job2.id)
      expect(results.every((r) => r.status === 'failed')).toBe(true)
    })

    it('returns empty array when no successful backup jobs exist', async () => {
      const warnSpy = vi.spyOn(logger, 'warn').mockReturnValue(logger)

      const results = await scheduleVerification(appId)
      expect(results).toEqual([])

      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('No successful backup jobs found for app'),
        appId,
      )
      warnSpy.mockRestore()
    })

    it('logs a warning when all scheduled verification attempts in the fallback loop fail', async () => {
      for (let i = 0; i < 3; i++) {
        createJob({
          app_id: appId,
          storage_target_id: localTargetId,
          triggered_by: 'manual',
          status: 'success',
          bytes_uploaded: 1000,
          file_path: `all-fail-job${i}.tar.gz`,
          triggered_at: `2026-06-21T${10 + i}:00:00.000Z`,
        })
      }

      mockStat.mockRejectedValue(new Error('File not found'))

      const warnSpy = vi.spyOn(logger, 'warn').mockReturnValue(logger)

      const results = await scheduleVerification(appId)

      expect(results).toHaveLength(3)
      expect(results.every((r) => r.status === 'failed')).toBe(true)
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('All scheduled verification attempts failed for app'),
        appId,
      )
      warnSpy.mockRestore()
    })
  })

  describe('Path Traversal Prevention', () => {
    it('allows valid filenames containing .. without traversing', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'folder/..env',
      })

      mockStat.mockResolvedValueOnce({ size: 1000 })

      const res = await verifyBackupFile(job.id, 'user')
      expect(res.status).toBe('success')
      expect(res.file_size_on_target).toBe(1000)
    })

    it('throws a 400 AppError if local target path traversal is detected', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: '../../etc/passwd',
      })

      await expect(verifyBackupFile(job.id, 'user')).rejects.toThrowError(
        expect.objectContaining({
          message: expect.stringContaining('Path traversal detected'),
          statusCode: 400,
        }),
      )
    })

    it('throws a 400 AppError if S3 target path traversal is detected', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: s3TargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: '../../etc/passwd',
      })

      await expect(verifyBackupFile(job.id, 'user')).rejects.toThrowError(
        expect.objectContaining({
          message: expect.stringContaining('Path traversal detected'),
          statusCode: 400,
        }),
      )
    })

    it('throws a 400 AppError if SFTP target path traversal is detected', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: sftpTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: '../../etc/passwd',
      })

      await expect(verifyBackupFile(job.id, 'user')).rejects.toThrowError(
        expect.objectContaining({
          message: expect.stringContaining('Path traversal detected'),
          statusCode: 400,
        }),
      )
    })
  })
})
