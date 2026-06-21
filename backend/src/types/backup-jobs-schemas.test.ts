import { describe, expect, it } from 'vitest'
import {
  selfReportBackupSchema,
  resultCallbackSchema,
  credentialResponseSchema,
} from './backup-jobs-schemas.js'

describe('selfReportBackupSchema', () => {
  it('passes for valid success payload', () => {
    const payload = {
      storage_target_id: 1,
      status: 'success',
      bytes_uploaded: 1024,
      duration_seconds: 45,
    }
    const result = selfReportBackupSchema.safeParse(payload)
    expect(result.success).toBe(true)
  })

  it('passes for valid failed payload with error_message', () => {
    const payload = {
      storage_target_id: 1,
      status: 'failed',
      error_message: 'Disk full',
    }
    const result = selfReportBackupSchema.safeParse(payload)
    expect(result.success).toBe(true)
  })

  it('fails if status is failed and error_message is missing or empty', () => {
    const payload = {
      storage_target_id: 1,
      status: 'failed',
    }
    const result = selfReportBackupSchema.safeParse(payload)
    expect(result.success).toBe(false)
  })

  it('fails for invalid status or missing required fields', () => {
    const result = selfReportBackupSchema.safeParse({
      storage_target_id: 1,
      status: 'in_progress',
    })
    expect(result.success).toBe(false)
  })

  it('fails for negative bytes_uploaded or duration_seconds', () => {
    const result = selfReportBackupSchema.safeParse({
      storage_target_id: 1,
      status: 'success',
      bytes_uploaded: -10,
    })
    expect(result.success).toBe(false)
  })
})

describe('resultCallbackSchema', () => {
  it('passes for valid success payload', () => {
    const payload = {
      status: 'success',
      bytes_uploaded: 5000000,
      duration_seconds: 120,
    }
    const result = resultCallbackSchema.safeParse(payload)
    expect(result.success).toBe(true)
  })

  it('passes for valid failed payload with error_message', () => {
    const payload = {
      status: 'failed',
      error_message: 'Connection timed out',
    }
    const result = resultCallbackSchema.safeParse(payload)
    expect(result.success).toBe(true)
  })

  it('fails if status is failed and error_message is missing', () => {
    const payload = {
      status: 'failed',
    }
    const result = resultCallbackSchema.safeParse(payload)
    expect(result.success).toBe(false)
  })
})

describe('credentialResponseSchema', () => {
  it('passes for a valid S3 config with secrets', () => {
    const payload = {
      type: 's3',
      s3_endpoint: 'https://s3.amazonaws.com',
      s3_region: 'us-east-1',
      s3_bucket: 'my-bucket',
      s3_access_key: 'unmasked-access-key',
      s3_secret_key: 'unmasked-secret-key',
      s3_path: 'backups/',
    }
    const result = credentialResponseSchema.safeParse(payload)
    expect(result.success).toBe(true)
  })

  it('passes for a valid Local config', () => {
    const payload = {
      type: 'local',
      local_path: '/var/data',
    }
    const result = credentialResponseSchema.safeParse(payload)
    expect(result.success).toBe(true)
  })

  it('passes for a valid SFTP config with private key and/or password', () => {
    const payload = {
      type: 'sftp',
      sftp_host: 'sftp.example.com',
      sftp_port: 22,
      sftp_username: 'ssh-user',
      sftp_private_key: 'unmasked-private-key',
      sftp_password: 'unmasked-password',
      sftp_path: '/remote/backups',
    }
    const result = credentialResponseSchema.safeParse(payload)
    expect(result.success).toBe(true)
  })

  it('fails for invalid or missing required config fields per type', () => {
    const payload = {
      type: 's3',
      s3_endpoint: 'https://s3.amazonaws.com',
      // s3_bucket is missing
    }
    const result = credentialResponseSchema.safeParse(payload)
    expect(result.success).toBe(false)
  })
})
