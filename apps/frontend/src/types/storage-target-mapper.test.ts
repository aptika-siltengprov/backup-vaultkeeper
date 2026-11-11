import { describe, expect, it } from 'vitest'
import { mapStorageTargetResponse } from './index'
import type {
  StorageTargetResponse,
  S3StorageTarget,
  LocalStorageTarget,
  SFTPStorageTarget,
} from './index'

function makeBaseResponse(
  overrides: Partial<StorageTargetResponse> & { type: StorageTargetResponse['type'] },
): StorageTargetResponse {
  return {
    id: 1,
    name: 'Test Target',
    status: 'active',
    description: null,
    created_at: '2026-06-18T10:00:00.000Z',
    updated_at: '2026-06-18T10:00:00.000Z',
    deleted_at: null,
    s3_endpoint: null,
    s3_region: null,
    s3_bucket: null,
    s3_access_key: null,
    s3_secret_key: null,
    s3_path: null,
    local_path: null,
    sftp_host: null,
    sftp_port: null,
    sftp_username: null,
    sftp_private_key: null,
    sftp_path: null,
    ...overrides,
  }
}

describe('mapStorageTargetResponse', () => {
  describe('valid S3 target', () => {
    it('maps to S3StorageTarget with required fields', () => {
      const response = makeBaseResponse({
        type: 's3',
        name: 'S3 Backup',
        description: 'S3 storage for backups',
        s3_endpoint: 'https://s3.amazonaws.com',
        s3_region: 'us-east-1',
        s3_bucket: 'my-bucket',
        s3_access_key: 'AKIAIOSFODNN7EXAMPLE',
        s3_secret_key: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
        s3_path: '/backups',
      })

      const result = mapStorageTargetResponse(response)

      expect(result.type).toBe('s3')
      if (result.type !== 's3') return // type guard
      const s3: S3StorageTarget = result
      expect(s3.id).toBe(1)
      expect(s3.name).toBe('S3 Backup')
      expect(s3.s3Endpoint).toBe('https://s3.amazonaws.com')
      expect(s3.s3Bucket).toBe('my-bucket')
      expect(s3.s3Region).toBe('us-east-1')
      expect(s3.s3Path).toBe('/backups')
      expect(s3.s3AccessKey).toBe('AKIAIOSFODNN7EXAMPLE')
      expect(s3.s3SecretKey).toBe('wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY')
    })
  })

  describe('valid Local target', () => {
    it('maps to LocalStorageTarget with required fields', () => {
      const response = makeBaseResponse({
        type: 'local',
        name: 'Local Backup',
        local_path: '/mnt/backups',
      })

      const result = mapStorageTargetResponse(response)

      expect(result.type).toBe('local')
      if (result.type !== 'local') return // type guard
      const local: LocalStorageTarget = result
      expect(local.id).toBe(1)
      expect(local.name).toBe('Local Backup')
      expect(local.localPath).toBe('/mnt/backups')
    })
  })

  describe('valid SFTP target', () => {
    it('maps to SFTPStorageTarget with required fields', () => {
      const response = makeBaseResponse({
        type: 'sftp',
        name: 'SFTP Backup',
        sftp_host: 'sftp.example.com',
        sftp_port: 22,
        sftp_username: 'backup-user',
        sftp_private_key: '-----BEGIN OPENSSH PRIVATE KEY-----',
        sftp_path: '/var/backups',
      })

      const result = mapStorageTargetResponse(response)

      expect(result.type).toBe('sftp')
      if (result.type !== 'sftp') return // type guard
      const sftp: SFTPStorageTarget = result
      expect(sftp.id).toBe(1)
      expect(sftp.name).toBe('SFTP Backup')
      expect(sftp.sftpHost).toBe('sftp.example.com')
      expect(sftp.sftpPort).toBe(22)
      expect(sftp.sftpUsername).toBe('backup-user')
      expect(sftp.sftpPrivateKey).toBe('-----BEGIN OPENSSH PRIVATE KEY-----')
      expect(sftp.sftpPath).toBe('/var/backups')
    })

    it('maps sftp_password when provided', () => {
      const response = makeBaseResponse({
        type: 'sftp',
        name: 'SFTP Backup',
        sftp_host: 'sftp.example.com',
        sftp_port: 22,
        sftp_username: 'backup-user',
        sftp_path: '/var/backups',
        sftp_password: '••••••••',
      })

      const result = mapStorageTargetResponse(response)

      expect(result.type).toBe('sftp')
      if (result.type !== 'sftp') return
      expect(result.sftpPassword).toBe('••••••••')
    })
  })

  describe('runtime guards', () => {
    it('throws when S3 target is missing s3_endpoint', () => {
      const response = makeBaseResponse({
        type: 's3',
        s3_endpoint: null,
        s3_bucket: 'my-bucket',
      })

      expect(() => mapStorageTargetResponse(response)).toThrow(
        'Invalid S3 target: missing s3_endpoint',
      )
    })

    it('throws when S3 target is missing s3_bucket', () => {
      const response = makeBaseResponse({
        type: 's3',
        s3_endpoint: 'https://s3.amazonaws.com',
        s3_bucket: null,
      })

      expect(() => mapStorageTargetResponse(response)).toThrow(
        'Invalid S3 target: missing s3_bucket',
      )
    })

    it('throws when Local target is missing local_path', () => {
      const response = makeBaseResponse({
        type: 'local',
        local_path: null,
      })

      expect(() => mapStorageTargetResponse(response)).toThrow(
        'Invalid local target: missing local_path',
      )
    })

    it('throws when SFTP target is missing sftp_host', () => {
      const response = makeBaseResponse({
        type: 'sftp',
        sftp_host: null,
        sftp_port: 22,
        sftp_username: 'user',
      })

      expect(() => mapStorageTargetResponse(response)).toThrow(
        'Invalid SFTP target: missing sftp_host',
      )
    })

    it('throws when SFTP target is missing sftp_username', () => {
      const response = makeBaseResponse({
        type: 'sftp',
        sftp_host: 'sftp.example.com',
        sftp_port: 22,
        sftp_username: null,
      })

      expect(() => mapStorageTargetResponse(response)).toThrow(
        'Invalid SFTP target: missing sftp_username',
      )
    })

    it('throws when SFTP target is missing sftp_port', () => {
      const response = makeBaseResponse({
        type: 'sftp',
        sftp_host: 'sftp.example.com',
        sftp_port: null,
        sftp_username: 'user',
      })

      expect(() => mapStorageTargetResponse(response)).toThrow(
        'Invalid SFTP target: missing sftp_port',
      )
    })

    it('throws when SFTP target is missing sftp_path', () => {
      const response = makeBaseResponse({
        type: 'sftp',
        sftp_host: 'sftp.example.com',
        sftp_port: 22,
        sftp_username: 'user',
        sftp_path: null,
      })

      expect(() => mapStorageTargetResponse(response)).toThrow(
        'Invalid SFTP target: missing sftp_path',
      )
    })
  })
})
