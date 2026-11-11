import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import { db } from '../db.js'
import { initDatabase } from '../db-init-service.js'
import {
  listStorageTargets,
  createStorageTarget,
  testStorageTargetConnection,
  updateStorageTarget,
  getStorageTargetWithSecrets,
} from './storage-targets-service.js'
import { AppError } from '../utils/app-error.js'
import type { StorageTargetResponse } from '../types/index.js'
import * as s3Tester from './connection-testers/s3-tester.js'
import * as sftpTester from './connection-testers/sftp-tester.js'
import { encrypt } from '../utils/encryption.js'
import { config } from '../config/index.js'

describe('storage-targets-service', () => {
  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
    db.prepare('DELETE FROM apps').run()
    db.prepare('DELETE FROM storage_targets').run()
  })

  it('listStorageTargets returns empty array when no targets exist', () => {
    // Act
    const targets = listStorageTargets()

    // Assert
    expect(targets).toEqual([])
  })

  it('listStorageTargets returns targets with secret fields omitted', () => {
    // Arrange
    const now = new Date().toISOString()
    db.prepare(
      `
      INSERT INTO storage_targets (
        name, type, status, created_at, updated_at,
        s3_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    ).run(
      'S3 Target',
      's3',
      'active',
      now,
      now,
      'https://s3.amazonaws.com',
      'us-east-1',
      'my-bucket',
      'secret-access-key',
      'secret-secret-key',
      'prefix/',
    )

    db.prepare(
      `
      INSERT INTO storage_targets (
        name, type, status, created_at, updated_at,
        sftp_host, sftp_port, sftp_username, sftp_private_key, sftp_path
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    ).run(
      'SFTP Target',
      'sftp',
      'active',
      now,
      now,
      'sftp.example.com',
      22,
      'ssh-user',
      'ssh-private-key-content',
      '/remote/path',
    )

    // Act
    const targets = listStorageTargets()

    // Assert
    expect(targets).toHaveLength(2)

    const s3Target = targets.find((t) => t.type === 's3')
    expect(s3Target).toBeDefined()
    expect(s3Target!.name).toBe('S3 Target')
    expect(s3Target!.s3_endpoint).toBe('https://s3.amazonaws.com')
    expect(s3Target).not.toHaveProperty('s3_access_key')
    expect(s3Target).not.toHaveProperty('s3_secret_key')

    const sftpTarget = targets.find((t) => t.type === 'sftp')
    expect(sftpTarget).toBeDefined()
    expect(sftpTarget!.name).toBe('SFTP Target')
    expect(sftpTarget!.sftp_host).toBe('sftp.example.com')
    expect(sftpTarget).not.toHaveProperty('sftp_private_key')
  })

  it('listStorageTargets filters out soft-deleted storage targets', () => {
    // Arrange
    const now = new Date().toISOString()
    db.prepare(
      `
      INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
      VALUES (?, ?, ?, ?, ?, ?)
      `,
    ).run('Local Active', 'local', 'active', now, now, '/tmp/active')

    db.prepare(
      `
      INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at, local_path)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
    ).run('Local Deleted', 'local', 'inactive', now, now, now, '/tmp/deleted')

    // Act
    const targets = listStorageTargets()

    // Assert
    expect(targets).toHaveLength(1)
    expect(targets[0].name).toBe('Local Active')
  })

  describe('createStorageTarget', () => {
    it('creates a local storage target successfully', () => {
      // Arrange
      const input = {
        name: 'My Local Backup',
        type: 'local' as const,
        description: 'A local test storage target',
        status: 'active' as const,
        local_path: '/var/backups/local',
      }

      // Act
      const created = createStorageTarget(input)

      // Assert
      expect(created.id).toBeDefined()
      expect(created.name).toBe(input.name)
      expect(created.type).toBe(input.type)
      expect(created.description).toBe(input.description)
      expect(created.status).toBe(input.status)
      expect(created.local_path).toBe(input.local_path)
      expect(created.created_at).toBeDefined()
      expect(created.updated_at).toBeDefined()
      expect(created.deleted_at).toBeNull()

      // Verify it was persisted to database
      const row = db.prepare('SELECT * FROM storage_targets WHERE id = ?').get(created.id) as any
      expect(row).toBeDefined()
      expect(row.name).toBe(input.name)
      expect(row.local_path).toBe(input.local_path)
    })

    it('creates an S3 storage target successfully with masked secrets returned', () => {
      const input = {
        name: 'My S3 Backup',
        type: 's3' as const,
        description: 'An S3 test storage target',
        status: 'active' as const,
        s3_endpoint: 'https://s3.amazonaws.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'MY_ACCESS_KEY_123',
        s3_secret_key: 'MY_SECRET_KEY_XYZ',
        s3_region: 'us-east-1',
        s3_path: '/backups',
      }

      const created = createStorageTarget(input)

      expect(created.id).toBeDefined()
      expect(created.name).toBe(input.name)
      expect(created.type).toBe(input.type)
      expect(created.s3_endpoint).toBe(input.s3_endpoint)
      expect(created.s3_bucket).toBe(input.s3_bucket)
      // access key is 17 chars: "MY_ACCESS_KEY_123". Masked: 13 stars + "_123"
      expect(created.s3_access_key).toBe('*************_123')
      expect(created.s3_secret_key).toBe('••••••••')
      expect(created.sftp_private_key).toBeUndefined()

      // Verify db contains encrypted secrets
      const row = db
        .prepare('SELECT * FROM storage_targets WHERE id = ?')
        .get(created.id) as StorageTargetResponse
      expect(row.s3_access_key).not.toBe('MY_ACCESS_KEY_123')
      expect(row.s3_secret_key).not.toBe('MY_SECRET_KEY_XYZ')
      expect(row.s3_access_key?.split(':')).toHaveLength(3)
      expect(row.s3_secret_key?.split(':')).toHaveLength(3)
    })

    it('creates an SFTP storage target successfully with defaulted port and masked private key', () => {
      const input = {
        name: 'My SFTP Backup',
        type: 'sftp' as const,
        status: 'active' as const,
        sftp_host: 'sftp.example.com',
        sftp_username: 'backup_user',
        sftp_private_key:
          '-----BEGIN OPENSSH PRIVATE KEY-----\nblobofkeycontenthere\n-----END OPENSSH PRIVATE KEY-----',
        sftp_path: '/remote/backups',
      }

      const created = createStorageTarget(input)

      expect(created.id).toBeDefined()
      expect(created.name).toBe(input.name)
      expect(created.type).toBe(input.type)
      expect(created.sftp_host).toBe(input.sftp_host)
      expect(created.sftp_port).toBe(22) // defaulted
      expect(created.sftp_username).toBe(input.sftp_username)
      expect(created.sftp_private_key).toBe('-----BEGIN OPENSSH PRIVATE KEY-----...')
      expect(created.s3_access_key).toBeUndefined()

      // Verify db contains encrypted secrets
      const row = db
        .prepare('SELECT * FROM storage_targets WHERE id = ?')
        .get(created.id) as StorageTargetResponse
      expect(row.sftp_private_key).not.toBe(input.sftp_private_key)
      expect(row.sftp_private_key?.split(':')).toHaveLength(3)
      expect(row.sftp_port).toBe(22)
    })

    it('creates an SFTP storage target successfully with password only (no private key)', () => {
      const input = {
        name: 'My SFTP Password Backup',
        type: 'sftp' as const,
        status: 'active' as const,
        sftp_host: 'sftp.example.com',
        sftp_username: 'backup_user',
        sftp_password: 'super-secret-password-123',
        sftp_path: '/remote/backups',
      }

      const created = createStorageTarget(input)

      expect(created.id).toBeDefined()
      expect(created.name).toBe(input.name)
      expect(created.type).toBe(input.type)
      expect(created.sftp_host).toBe(input.sftp_host)
      expect(created.sftp_port).toBe(22)
      expect(created.sftp_username).toBe(input.sftp_username)
      expect(created.sftp_password).toBe('••••••••')
      expect(created.sftp_private_key).toBeUndefined()

      // Verify db contains encrypted secrets
      const row = db
        .prepare('SELECT * FROM storage_targets WHERE id = ?')
        .get(created.id) as StorageTargetResponse
      expect(row.sftp_password).not.toBe(input.sftp_password)
      expect(row.sftp_password?.split(':')).toHaveLength(3)
      expect(row.sftp_private_key).toBeNull()
    })

    it('creates an SFTP storage target successfully with both password and private key', () => {
      const input = {
        name: 'My SFTP Dual Auth Backup',
        type: 'sftp' as const,
        status: 'active' as const,
        sftp_host: 'sftp.example.com',
        sftp_username: 'backup_user',
        sftp_private_key:
          '-----BEGIN OPENSSH PRIVATE KEY-----\nblobofkeycontenthere\n-----END OPENSSH PRIVATE KEY-----',
        sftp_password: 'super-secret-password-123',
        sftp_path: '/remote/backups',
      }

      const created = createStorageTarget(input)

      expect(created.id).toBeDefined()
      expect(created.sftp_private_key).toBe('-----BEGIN OPENSSH PRIVATE KEY-----...')
      expect(created.sftp_password).toBe('••••••••')

      // Verify db contains encrypted secrets
      const row = db
        .prepare('SELECT * FROM storage_targets WHERE id = ?')
        .get(created.id) as StorageTargetResponse
      expect(row.sftp_private_key).not.toBe(input.sftp_private_key)
      expect(row.sftp_private_key?.split(':')).toHaveLength(3)
      expect(row.sftp_password).not.toBe(input.sftp_password)
      expect(row.sftp_password?.split(':')).toHaveLength(3)
    })
  })

  describe('testStorageTargetConnection', () => {
    it('returns success for a valid local target', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Local Target', 'local', 'active', now, now, '/tmp')

      const result = await testStorageTargetConnection(lastInsertRowid as number)

      expect(result).toEqual({
        success: true,
        message: "Connected to local path '/tmp'",
      })
    })

    it('returns error for a local target with non-existent path', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Local Target Bad', 'local', 'active', now, now, '/nonexistent-path-for-testing')

      const result = await testStorageTargetConnection(lastInsertRowid as number)

      expect(result).toEqual({
        success: false,
        error: "Local: path '/nonexistent-path-for-testing' does not exist",
      })
    })

    it('throws AppError(404) for non-existent target', async () => {
      await expect(testStorageTargetConnection(9999)).rejects.toThrow(AppError)
      try {
        await testStorageTargetConnection(9999)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
      }
    })

    it('throws AppError(404) for soft-deleted target', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('Deleted Target', 'local', 'inactive', now, now, now, '/tmp/deleted')

      await expect(testStorageTargetConnection(lastInsertRowid as number)).rejects.toThrow(AppError)
      try {
        await testStorageTargetConnection(lastInsertRowid as number)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
      }
    })

    it('dispatches to testS3Connection for S3 targets with decrypted credentials', async () => {
      const now = new Date().toISOString()
      const encryptedAccessKey = encrypt('key', config.betterAuthSecret)
      const encryptedSecretKey = encrypt('secret', config.betterAuthSecret)

      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (
            name, type, status, created_at, updated_at,
            s3_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          'S3 Target',
          's3',
          'active',
          now,
          now,
          'https://s3.example.com',
          'us-east-1',
          'my-bucket',
          encryptedAccessKey,
          encryptedSecretKey,
        )

      const spy = vi.spyOn(s3Tester, 'testS3Connection').mockResolvedValue({
        success: true,
        message: 'Mock S3 Connection Success',
      })

      const result = await testStorageTargetConnection(lastInsertRowid as number)

      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          s3_access_key: 'key',
          s3_secret_key: 'secret',
        }),
      )
      expect(result).toEqual({
        success: true,
        message: 'Mock S3 Connection Success',
      })
    })

    it('dispatches to testSftpConnection for SFTP targets with decrypted credentials', async () => {
      const now = new Date().toISOString()
      const encryptedPassword = encrypt('pass', config.betterAuthSecret)

      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (
            name, type, status, created_at, updated_at,
            sftp_host, sftp_username, sftp_password, sftp_path
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          'SFTP Target',
          'sftp',
          'active',
          now,
          now,
          'localhost',
          'user',
          encryptedPassword,
          '/path',
        )

      const spy = vi.spyOn(sftpTester, 'testSftpConnection').mockResolvedValue({
        success: true,
        message: 'Mock SFTP Connection Success',
      })

      const result = await testStorageTargetConnection(lastInsertRowid as number)

      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          sftp_password: 'pass',
        }),
      )
      expect(result).toEqual({
        success: true,
        message: 'Mock SFTP Connection Success',
      })
    })
  })

  describe('validation', () => {
    it('throws AppError with fieldErrors for S3 missing required fields', () => {
      const input = {
        name: 'S3 Test',
        type: 's3',
      }
      expect(() => createStorageTarget(input)).toThrow(AppError)
      try {
        createStorageTarget(input)
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
        expect(err.fieldErrors.s3_endpoint).toContain('s3_endpoint is required for s3 type')
        expect(err.fieldErrors.s3_bucket).toContain('s3_bucket is required for s3 type')
        expect(err.fieldErrors.s3_access_key).toContain('s3_access_key is required for s3 type')
        expect(err.fieldErrors.s3_secret_key).toContain('s3_secret_key is required for s3 type')
      }
    })

    it('throws AppError when s3_endpoint is not a valid URL', () => {
      const input = {
        name: 'S3 Test',
        type: 's3',
        s3_endpoint: 'not-a-url',
        s3_bucket: 'my-bucket',
        s3_access_key: 'key',
        s3_secret_key: 'secret',
      }
      expect(() => createStorageTarget(input)).toThrow(AppError)
      try {
        createStorageTarget(input)
      } catch (err: any) {
        expect(err.fieldErrors.s3_endpoint).toContain('s3_endpoint must be a valid URL')
      }
    })

    it('throws AppError with fieldErrors for SFTP missing required fields', () => {
      const input = {
        name: 'SFTP Test',
        type: 'sftp',
      }
      expect(() => createStorageTarget(input)).toThrow(AppError)
      try {
        createStorageTarget(input)
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
        expect(err.fieldErrors.sftp_host).toContain('sftp_host is required for sftp type')
        expect(err.fieldErrors.sftp_username).toContain('sftp_username is required for sftp type')
        expect(err.fieldErrors.sftp_private_key).toContain(
          'At least one of sftp_private_key or sftp_password is required',
        )
        expect(err.fieldErrors.sftp_path).toContain('sftp_path is required for sftp type')
      }
    })

    it('rejects s3_endpoint with javascript: protocol (create)', () => {
      const input = {
        name: 'S3 Test',
        type: 's3',
        s3_endpoint: 'javascript:alert(1)',
        s3_bucket: 'my-bucket',
        s3_access_key: 'key',
        s3_secret_key: 'secret',
      }
      expect(() => createStorageTarget(input)).toThrow(AppError)
      try {
        createStorageTarget(input)
      } catch (err: any) {
        expect(err.fieldErrors.s3_endpoint).toContain('s3_endpoint must use http or https protocol')
      }
    })

    it('rejects s3_endpoint with ftp:// protocol (create)', () => {
      const input = {
        name: 'S3 Test',
        type: 's3',
        s3_endpoint: 'ftp://example.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'key',
        s3_secret_key: 'secret',
      }
      expect(() => createStorageTarget(input)).toThrow(AppError)
      try {
        createStorageTarget(input)
      } catch (err: any) {
        expect(err.fieldErrors.s3_endpoint).toContain('s3_endpoint must use http or https protocol')
      }
    })

    it('accepts s3_endpoint with https:// protocol (create)', () => {
      const result = createStorageTarget({
        name: 'S3 Test',
        type: 's3',
        s3_endpoint: 'https://s3.example.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'key',
        s3_secret_key: 'secret',
      })
      expect(result.s3_endpoint).toBe('https://s3.example.com')
    })

    it('rejects local_path with relative path (create)', () => {
      const input = {
        name: 'Local Test',
        type: 'local',
        local_path: '../../etc',
      }
      expect(() => createStorageTarget(input)).toThrow(AppError)
      try {
        createStorageTarget(input)
      } catch (err: any) {
        expect(err.fieldErrors.local_path).toContain(
          'local_path must be an absolute path starting with /',
        )
      }
    })

    it('accepts local_path with absolute path (create)', () => {
      const result = createStorageTarget({
        name: 'Local Test',
        type: 'local',
        local_path: '/mnt/backups',
      })
      expect(result.local_path).toBe('/mnt/backups')
    })

    it('throws AppError when sftp_port is invalid', () => {
      const input = {
        name: 'SFTP Test',
        type: 'sftp',
        sftp_host: 'host',
        sftp_username: 'user',
        sftp_private_key: 'key',
        sftp_path: '/path',
        sftp_port: 99999,
      }
      expect(() => createStorageTarget(input)).toThrow(AppError)
    })
  })

  describe('validateStorageTargetUpdateInput', () => {
    it('rejects update s3_endpoint with non-HTTP(S) scheme', () => {
      expect(() => updateStorageTarget(0, { s3_endpoint: 'javascript:alert(1)' })).toThrow(AppError)
    })

    it('rejects update local_path with relative path', () => {
      expect(() => updateStorageTarget(0, { local_path: 'relative/path' })).toThrow(AppError)
    })

    it('rejects update with empty sftp_path', () => {
      expect(() => updateStorageTarget(0, { sftp_path: '' })).toThrow(AppError)
    })

    it('accepts update with valid s3_endpoint', () => {
      const target = createStorageTarget({
        name: 'S3 Update Test',
        type: 's3',
        s3_endpoint: 'https://s3.example.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'key',
        s3_secret_key: 'secret',
      })
      const updated = updateStorageTarget(target.id, {
        s3_endpoint: 'https://new-endpoint.com',
      })
      expect(updated.s3_endpoint).toBe('https://new-endpoint.com')
    })

    it('accepts update with absolute local_path', () => {
      const target = createStorageTarget({
        name: 'Local Update Test',
        type: 'local',
        local_path: '/var/backups',
      })
      const updated = updateStorageTarget(target.id, {
        local_path: '/mnt/backups',
      })
      expect(updated.local_path).toBe('/mnt/backups')
    })

    it('rejects update with null local_path on local target', () => {
      const target = createStorageTarget({
        name: 'Local Null Test',
        type: 'local',
        local_path: '/var/backups',
      })
      expect(() => updateStorageTarget(target.id, { local_path: null })).toThrow(AppError)
    })

    it('accepts update when s3_endpoint is not provided (not in body)', () => {
      const target = createStorageTarget({
        name: 'S3 No Endpoint Body',
        type: 's3',
        s3_endpoint: 'https://s3.example.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'key',
        s3_secret_key: 'secret',
      })
      const updated = updateStorageTarget(target.id, { name: 'Renamed S3' })
      expect(updated.name).toBe('Renamed S3')
      expect(updated.s3_endpoint).toBe('https://s3.example.com')
    })
  })

  describe('updateStorageTarget type-conditional validation', () => {
    it('rejects update S3 target with empty s3_endpoint', () => {
      const target = createStorageTarget({
        name: 'S3 Empty Endpoint',
        type: 's3',
        s3_endpoint: 'https://s3.example.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'key',
        s3_secret_key: 'secret',
      })
      expect(() => updateStorageTarget(target.id, { s3_endpoint: '' })).toThrow(AppError)
    })

    it('rejects update S3 target with empty s3_bucket', () => {
      const target = createStorageTarget({
        name: 'S3 Empty Bucket',
        type: 's3',
        s3_endpoint: 'https://s3.example.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'key',
        s3_secret_key: 'secret',
      })
      expect(() => updateStorageTarget(target.id, { s3_bucket: '' })).toThrow(AppError)
    })

    it('rejects update local target with empty local_path', () => {
      const target = createStorageTarget({
        name: 'Local Empty Path',
        type: 'local',
        local_path: '/var/backups',
      })
      expect(() => updateStorageTarget(target.id, { local_path: '' })).toThrow(AppError)
    })

    it('rejects update SFTP target with empty sftp_host', () => {
      const target = createStorageTarget({
        name: 'SFTP Empty Host',
        type: 'sftp',
        sftp_host: 'sftp.example.com',
        sftp_username: 'user',
        sftp_private_key: 'key',
        sftp_path: '/path',
      })
      expect(() => updateStorageTarget(target.id, { sftp_host: '' })).toThrow(AppError)
    })

    it('rejects update SFTP target with empty sftp_username', () => {
      const target = createStorageTarget({
        name: 'SFTP Empty User',
        type: 'sftp',
        sftp_host: 'sftp.example.com',
        sftp_username: 'user',
        sftp_private_key: 'key',
        sftp_path: '/path',
      })
      expect(() => updateStorageTarget(target.id, { sftp_username: '' })).toThrow(AppError)
    })

    it('rejects update SFTP target with empty sftp_path', () => {
      const target = createStorageTarget({
        name: 'SFTP Empty Path',
        type: 'sftp',
        sftp_host: 'sftp.example.com',
        sftp_username: 'user',
        sftp_private_key: 'key',
        sftp_path: '/path',
      })
      expect(() => updateStorageTarget(target.id, { sftp_path: '' })).toThrow(AppError)
    })

    it('accepts update S3 target with valid s3_endpoint', () => {
      const target = createStorageTarget({
        name: 'S3 Valid Update',
        type: 's3',
        s3_endpoint: 'https://s3.example.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'key',
        s3_secret_key: 'secret',
      })
      const updated = updateStorageTarget(target.id, {
        s3_endpoint: 'https://new-endpoint.com',
      })
      expect(updated.s3_endpoint).toBe('https://new-endpoint.com')
    })

    it('accepts update local target with absolute local_path', () => {
      const target = createStorageTarget({
        name: 'Local Valid Update',
        type: 'local',
        local_path: '/var/backups',
      })
      const updated = updateStorageTarget(target.id, {
        local_path: '/mnt/backups',
      })
      expect(updated.local_path).toBe('/mnt/backups')
    })

    it('allows S3 update when s3_endpoint is not provided (not in body)', () => {
      const target = createStorageTarget({
        name: 'S3 No Endpoint Body',
        type: 's3',
        s3_endpoint: 'https://s3.example.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'key',
        s3_secret_key: 'secret',
      })
      const updated = updateStorageTarget(target.id, { name: 'Renamed S3' })
      expect(updated.name).toBe('Renamed S3')
      expect(updated.s3_endpoint).toBe('https://s3.example.com')
    })
  })

  describe('getStorageTargetWithSecrets', () => {
    it('returns target with unmasked secrets for s3 and deletes sftp fields', () => {
      const target = createStorageTarget({
        name: 'S3 Unmasked Test',
        type: 's3',
        s3_endpoint: 'https://s3.amazonaws.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'unmasked-access-key',
        s3_secret_key: 'unmasked-secret-key',
      })

      const result = getStorageTargetWithSecrets(target.id)
      expect(result).toBeDefined()
      expect(result.name).toBe('S3 Unmasked Test')
      expect(result.s3_access_key).toBe('unmasked-access-key')
      expect(result.s3_secret_key).toBe('unmasked-secret-key')
      expect(result).not.toHaveProperty('sftp_password')
      expect(result).not.toHaveProperty('sftp_private_key')
    })

    it('returns target with unmasked secrets for sftp and deletes s3 fields', () => {
      const target = createStorageTarget({
        name: 'SFTP Unmasked Test',
        type: 'sftp',
        sftp_host: 'sftp.example.com',
        sftp_username: 'ssh-user',
        sftp_password: 'unmasked-password',
        sftp_private_key: 'unmasked-private-key',
        sftp_path: '/path',
      })

      const result = getStorageTargetWithSecrets(target.id)
      expect(result).toBeDefined()
      expect(result.sftp_password).toBe('unmasked-password')
      expect(result.sftp_private_key).toBe('unmasked-private-key')
      expect(result).not.toHaveProperty('s3_access_key')
      expect(result).not.toHaveProperty('s3_secret_key')
    })

    it('throws AppError(404) if target not found', () => {
      expect(() => getStorageTargetWithSecrets(999999)).toThrow(AppError)
    })

    it('throws AppError(404) if target is soft-deleted', () => {
      const target = createStorageTarget({
        name: 'Soft Deleted Target',
        type: 'local',
        local_path: '/path',
      })
      const now = new Date().toISOString()
      db.prepare('UPDATE storage_targets SET deleted_at = ? WHERE id = ?').run(now, target.id)

      expect(() => getStorageTargetWithSecrets(target.id)).toThrow(AppError)
    })
  })

  describe('updateStorageTarget encryption', () => {
    it('encrypts new credentials on update', () => {
      const target = createStorageTarget({
        name: 'S3 Update Encrypt Test',
        type: 's3',
        s3_endpoint: 'https://s3.example.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'old-access-key',
        s3_secret_key: 'old-secret-key',
      })

      const updated = updateStorageTarget(target.id, {
        s3_access_key: 'new-access-key',
        s3_secret_key: 'new-secret-key',
      })

      // Masked read path should return correct masked format
      expect(updated.s3_access_key).toBe('**********-key')
      expect(updated.s3_secret_key).toBe('••••••••')

      // Check raw database row
      const row = db
        .prepare('SELECT s3_access_key, s3_secret_key FROM storage_targets WHERE id = ?')
        .get(target.id) as StorageTargetResponse
      expect(row.s3_access_key).not.toBe('new-access-key')
      expect(row.s3_secret_key).not.toBe('new-secret-key')
      expect(row.s3_access_key?.split(':')).toHaveLength(3)
      expect(row.s3_secret_key?.split(':')).toHaveLength(3)
    })

    it('preserves existing encrypted secrets when update body omits or passes blank values', () => {
      const target = createStorageTarget({
        name: 'S3 Update Preserve Test',
        type: 's3',
        s3_endpoint: 'https://s3.example.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'original-access-key',
        s3_secret_key: 'original-secret-key',
      })

      // Fetch the raw encrypted values from DB before update
      const beforeRow = db
        .prepare('SELECT s3_access_key, s3_secret_key FROM storage_targets WHERE id = ?')
        .get(target.id) as any
      const originalEncryptedAccessKey = beforeRow.s3_access_key
      const originalEncryptedSecretKey = beforeRow.s3_secret_key

      // Update name but omit secrets / pass blank values
      const updated = updateStorageTarget(target.id, {
        name: 'Renamed Target',
        s3_access_key: '   ',
        s3_secret_key: '',
      })

      // The DB values should remain EXACTLY the same
      const afterRow = db
        .prepare('SELECT s3_access_key, s3_secret_key FROM storage_targets WHERE id = ?')
        .get(target.id) as any
      expect(afterRow.s3_access_key).toBe(originalEncryptedAccessKey)
      expect(afterRow.s3_secret_key).toBe(originalEncryptedSecretKey)

      // Masked read should still work correctly
      expect(updated.s3_access_key).toBe('***************-key')
      expect(updated.s3_secret_key).toBe('••••••••')
    })
  })

  describe('startup migration', () => {
    it('automatically encrypts plaintext credentials on database initialization', () => {
      const now = new Date().toISOString()

      // Directly insert plaintext targets
      const { lastInsertRowid: s3Id } = db
        .prepare(
          `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          s3_endpoint, s3_bucket, s3_access_key, s3_secret_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
        )
        .run(
          'Plain S3 Target',
          's3',
          'active',
          now,
          now,
          'https://s3.example.com',
          'my-bucket',
          'plaintext-access-key',
          'plaintext-secret-key',
        )

      const { lastInsertRowid: sftpId } = db
        .prepare(
          `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          sftp_host, sftp_username, sftp_password, sftp_private_key, sftp_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
        )
        .run(
          'Plain SFTP Target',
          'sftp',
          'active',
          now,
          now,
          'localhost',
          'user',
          'plaintext-password',
          'plaintext-private-key',
          '/path',
        )

      // Call initDatabase() to trigger the migration
      initDatabase()

      // Fetch the raw rows from database directly
      const rawS3 = db
        .prepare('SELECT s3_access_key, s3_secret_key FROM storage_targets WHERE id = ?')
        .get(s3Id) as StorageTargetResponse
      const rawSftp = db
        .prepare('SELECT sftp_password, sftp_private_key FROM storage_targets WHERE id = ?')
        .get(sftpId) as StorageTargetResponse

      // They should be encrypted
      expect(rawS3.s3_access_key).not.toBe('plaintext-access-key')
      expect(rawS3.s3_secret_key).not.toBe('plaintext-secret-key')
      expect(rawS3.s3_access_key?.split(':')).toHaveLength(3)
      expect(rawS3.s3_secret_key?.split(':')).toHaveLength(3)

      expect(rawSftp.sftp_password).not.toBe('plaintext-password')
      expect(rawSftp.sftp_private_key).not.toBe('plaintext-private-key')
      expect(rawSftp.sftp_password?.split(':')).toHaveLength(3)
      expect(rawSftp.sftp_private_key?.split(':')).toHaveLength(3)
    })
  })
})
