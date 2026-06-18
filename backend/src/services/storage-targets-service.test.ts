import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import { db } from '../db.js'
import { initDatabase } from '../db-init-service.js'
import {
  listStorageTargets,
  createStorageTarget,
  getStorageTargetById,
} from './storage-targets-service.js'

describe('storage-targets-service', () => {
  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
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
  })
})
