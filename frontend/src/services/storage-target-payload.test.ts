import { describe, it, expect } from 'vitest'
import { toCreatePayload, toUpdatePayload, mapFieldErrors } from './storage-target-payload'
import type { StorageTargetInput } from '@/types'

describe('toCreatePayload', () => {
  it('builds local payload with local_path', () => {
    const input: StorageTargetInput = {
      name: 'Local Target',
      type: 'local',
      status: 'active',
      description: 'A local backup',
      localPath: '/var/backups',
    }

    const result = toCreatePayload(input)

    expect(result).toEqual({
      name: 'Local Target',
      type: 'local',
      status: 'active',
      description: 'A local backup',
      local_path: '/var/backups',
    })
  })

  it('builds S3 payload with all S3 fields', () => {
    const input: StorageTargetInput = {
      name: 'S3 Target',
      type: 's3',
      status: 'active',
      description: 'S3 storage',
      s3Endpoint: 'https://s3.amazonaws.com',
      s3Region: 'us-east-1',
      s3Bucket: 'my-bucket',
      s3AccessKey: 'AKIA123',
      s3SecretKey: 'secret123',
      s3Path: 'backups',
    }

    const result = toCreatePayload(input)

    expect(result).toEqual({
      name: 'S3 Target',
      type: 's3',
      status: 'active',
      description: 'S3 storage',
      s3_endpoint: 'https://s3.amazonaws.com',
      s3_region: 'us-east-1',
      s3_bucket: 'my-bucket',
      s3_access_key: 'AKIA123',
      s3_secret_key: 'secret123',
      s3_path: 'backups',
    })
  })

  it('builds S3 payload without optional s3_region and s3_path', () => {
    const input: StorageTargetInput = {
      name: 'S3 Minimal',
      type: 's3',
      status: 'active',
      s3Endpoint: 'https://s3.example.com',
      s3Bucket: 'bucket',
      s3AccessKey: 'key',
      s3SecretKey: 'secret',
    }

    const result = toCreatePayload(input)

    expect(result).toEqual({
      name: 'S3 Minimal',
      type: 's3',
      status: 'active',
      description: undefined,
      s3_endpoint: 'https://s3.example.com',
      s3_bucket: 'bucket',
      s3_access_key: 'key',
      s3_secret_key: 'secret',
    })
    expect(result).not.toHaveProperty('s3_region')
    expect(result).not.toHaveProperty('s3_path')
  })

  it('builds SFTP payload with all SFTP fields', () => {
    const input: StorageTargetInput = {
      name: 'SFTP Target',
      type: 'sftp',
      status: 'active',
      description: 'SFTP storage',
      sftpHost: 'sftp.example.com',
      sftpPort: 22,
      sftpUsername: 'sftpuser',
      sftpPrivateKey: 'pem-key',
      sftpPath: '/var/backups',
    }

    const result = toCreatePayload(input)

    expect(result).toEqual({
      name: 'SFTP Target',
      type: 'sftp',
      status: 'active',
      description: 'SFTP storage',
      sftp_host: 'sftp.example.com',
      sftp_port: 22,
      sftp_username: 'sftpuser',
      sftp_private_key: 'pem-key',
      sftp_path: '/var/backups',
    })
  })
})

describe('toUpdatePayload', () => {
  it('builds local update payload', () => {
    const input: StorageTargetInput = {
      name: 'Updated Local',
      type: 'local',
      status: 'active',
      description: 'Updated',
      localPath: '/mnt/updated',
    }

    const result = toUpdatePayload(input)

    expect(result).toEqual({
      name: 'Updated Local',
      status: 'active',
      description: 'Updated',
      local_path: '/mnt/updated',
    })
    expect(result).not.toHaveProperty('type')
  })

  it('builds S3 update payload with secrets included', () => {
    const input: StorageTargetInput = {
      name: 'Updated S3',
      type: 's3',
      status: 'active',
      description: '',
      s3Endpoint: 'https://s3.custom.com',
      s3Bucket: 'my-bucket',
      s3AccessKey: 'new-access-key',
      s3SecretKey: 'new-secret-key',
    }

    const result = toUpdatePayload(input)

    expect(result).toEqual({
      name: 'Updated S3',
      status: 'active',
      description: '',
      s3_endpoint: 'https://s3.custom.com',
      s3_bucket: 'my-bucket',
      s3_access_key: 'new-access-key',
      s3_secret_key: 'new-secret-key',
    })
  })

  it('omits empty S3 secrets from update payload', () => {
    const input: StorageTargetInput = {
      name: 'Updated Local',
      type: 's3',
      status: 'active',
      s3Endpoint: 'https://s3.custom.com',
      s3Bucket: 'my-bucket',
      s3AccessKey: '',
      s3SecretKey: '',
    }

    const result = toUpdatePayload(input)

    expect(result.s3_endpoint).toBe('https://s3.custom.com')
    expect(result).not.toHaveProperty('s3_access_key')
    expect(result).not.toHaveProperty('s3_secret_key')
  })

  it('omits whitespace-only S3 secrets from update payload', () => {
    const input: StorageTargetInput = {
      name: 'S3 Whitespace',
      type: 's3',
      status: 'active',
      s3Endpoint: 'https://s3.custom.com',
      s3Bucket: 'bucket',
      s3AccessKey: '   ',
      s3SecretKey: '   ',
    }

    const result = toUpdatePayload(input)

    expect(result).not.toHaveProperty('s3_access_key')
    expect(result).not.toHaveProperty('s3_secret_key')
  })

  it('builds SFTP update payload with secret included', () => {
    const input: StorageTargetInput = {
      name: 'Updated SFTP',
      type: 'sftp',
      status: 'active',
      description: '',
      sftpHost: 'sftp.new.com',
      sftpPort: 2222,
      sftpUsername: 'newuser',
      sftpPrivateKey: 'new-pem-key',
      sftpPath: '/new/path',
    }

    const result = toUpdatePayload(input)

    expect(result).toEqual({
      name: 'Updated SFTP',
      status: 'active',
      description: '',
      sftp_host: 'sftp.new.com',
      sftp_port: 2222,
      sftp_username: 'newuser',
      sftp_private_key: 'new-pem-key',
      sftp_path: '/new/path',
    })
  })

  it('omits empty SFTP private key from update payload', () => {
    const input: StorageTargetInput = {
      name: 'SFTP No Key',
      type: 'sftp',
      status: 'active',
      sftpHost: 'sftp.example.com',
      sftpPort: 22,
      sftpUsername: 'user',
      sftpPrivateKey: '',
      sftpPath: '/path',
    }

    const result = toUpdatePayload(input)

    expect(result.sftp_host).toBe('sftp.example.com')
    expect(result).not.toHaveProperty('sftp_private_key')
  })
})

describe('mapFieldErrors', () => {
  it('maps snake_case field keys to camelCase', () => {
    const errData = {
      message: 'Validation failed',
      fieldErrors: {
        local_path: ['local_path is required'],
        name: ['Name must be unique'],
      },
    }

    const result = mapFieldErrors(errData)

    expect(result).toEqual({
      localPath: ['local_path is required'],
      name: ['Name must be unique'],
    })
    expect(result).not.toHaveProperty('local_path')
  })

  it('maps S3 and SFTP field keys', () => {
    const errData = {
      message: 'Validation failed',
      fieldErrors: {
        s3_endpoint: ['s3_endpoint is required'],
        sftp_host: ['sftp_host is required'],
      },
    }

    const result = mapFieldErrors(errData)

    expect(result).toEqual({
      s3Endpoint: ['s3_endpoint is required'],
      sftpHost: ['sftp_host is required'],
    })
  })

  it('passes through unmapped keys unchanged', () => {
    const errData = {
      message: 'Error',
      fieldErrors: {
        unknown_field: ['Some error'],
      },
    }

    const result = mapFieldErrors(errData)

    expect(result).toEqual({
      unknown_field: ['Some error'],
    })
  })

  it('returns undefined when no fieldErrors present', () => {
    const errData = {
      message: 'Server error',
    }

    const result = mapFieldErrors(errData)

    expect(result).toBeUndefined()
  })
})
