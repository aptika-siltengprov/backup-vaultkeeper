import { describe, it, expect, beforeEach, vi } from 'vitest'
import { db } from '../db.js'
import { createApp } from './apps-service.js'
import { createStorageTarget } from './storage-targets-service.js'
import { createJob } from './backup-jobs-service.js'
import { getBackupFileStream } from './backup-download-service.js'
import { Readable } from 'node:stream'

// Mock fs
const mockCreateReadStream = vi.fn()
vi.mock(import('node:fs'), async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    createReadStream: (...args: any[]) => mockCreateReadStream(...args),
  }
})

// Mock S3Client
const mockSend = vi.fn()
vi.mock(import('@aws-sdk/client-s3'), () => {
  return {
    S3Client: class {
      send = mockSend
      destroy = vi.fn()
    },
    GetObjectCommand: class {
      constructor(public params: any) {}
    },
  } as any
})

// Mock ssh2
vi.mock(import('ssh2'), async () => {
  const { EventEmitter } = await import('node:events')
  class MockClient extends EventEmitter {
    connect() {
      process.nextTick(() => this.emit('ready'))
    }
    sftp(callback: (err: any, sftp: any) => void) {
      process.nextTick(() => {
        const sftpMock = {
          createReadStream: (_filePath: string) => {
            const mockStream = Readable.from(['file content'])
            return mockStream
          },
        }
        callback(null, sftpMock)
      })
    }
    end() {}
  }
  return { Client: MockClient } as any
})

describe('Backup Download Service', () => {
  let appId: number
  let localTargetId: number
  let s3TargetId: number
  let sftpTargetId: number

  beforeEach(() => {
    db.prepare('DELETE FROM backup_jobs').run()
    db.prepare('DELETE FROM apps').run()
    db.prepare('DELETE FROM storage_targets').run()

    const app = createApp({
      name: 'Download Test App',
      url: 'http://localhost:3000',
      status: 'active',
    })
    appId = app.id

    const local = createStorageTarget({
      name: 'Local Target',
      type: 'local',
      local_path: '/tmp/test-local-download',
    })
    localTargetId = local.id

    const s3 = createStorageTarget({
      name: 'S3 Target',
      type: 's3',
      s3_endpoint: 'http://s3.localhost',
      s3_bucket: 'my-bucket',
      s3_access_key: 'access',
      s3_secret_key: 'secret',
    })
    s3TargetId = s3.id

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
  })

  describe('Valid Downloads', () => {
    it('succeeds for valid local target path', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: localTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'backups/backup-01.tar.gz',
      })

      const dummyStream = Readable.from([])
      mockCreateReadStream.mockReturnValueOnce(dummyStream)

      const res = await getBackupFileStream(job.id)
      expect(res.stream).toBe(dummyStream)
      expect(res.fileName).toBe(job.file_name || `backup-${job.id}`)
      expect(res.contentType).toBe('application/octet-stream')
    })

    it('succeeds for valid S3 target path', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: s3TargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'backups/backup-02.tar.gz',
      })

      const dummyStream = Readable.from(['s3 content'])
      mockSend.mockResolvedValueOnce({
        Body: dummyStream,
        ContentType: 'application/gzip',
        ContentLength: 10,
      })

      const res = await getBackupFileStream(job.id)
      expect(res.stream).toBe(dummyStream)
      expect(res.contentType).toBe('application/gzip')
      expect(res.contentLength).toBe(10)
    })

    it('succeeds for valid SFTP target path', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: sftpTargetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: 'backups/backup-03.tar.gz',
      })

      const res = await getBackupFileStream(job.id)
      expect(res.contentType).toBe('application/octet-stream')
      expect(res.stream).toBeDefined()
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

      const dummyStream = Readable.from([])
      mockCreateReadStream.mockReturnValueOnce(dummyStream)

      const res = await getBackupFileStream(job.id)
      expect(res.stream).toBe(dummyStream)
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

      await expect(getBackupFileStream(job.id)).rejects.toThrowError(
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

      await expect(getBackupFileStream(job.id)).rejects.toThrowError(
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

      await expect(getBackupFileStream(job.id)).rejects.toThrowError(
        expect.objectContaining({
          message: expect.stringContaining('Path traversal detected'),
          statusCode: 400,
        }),
      )
    })
  })
})
