import { Readable } from 'node:stream'
import type { StorageTargetResponse } from '../storage-targets/storage-targets.schemas.js'
import type { FileStats, FileStreamResult, StorageDriver, TestResult } from './types.js'

/**
 * Creates a full StorageTargetResponse with sensible defaults.
 * Override any field via the `overrides` parameter.
 */
export function createMockTarget(
  overrides: Partial<StorageTargetResponse> = {},
): StorageTargetResponse {
  return {
    id: 1,
    name: 'Mock Target',
    type: 'local',
    status: 'active',
    description: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    deleted_at: null,
    // S3
    s3_endpoint: null,
    s3_public_endpoint: null,
    s3_region: null,
    s3_bucket: null,
    s3_access_key: null,
    s3_secret_key: null,
    s3_path: null,
    // Local
    local_path: null,
    // SFTP
    sftp_host: null,
    sftp_port: null,
    sftp_username: null,
    sftp_private_key: null,
    sftp_password: null,
    sftp_path: null,
    ...overrides,
  }
}

/**
 * In-memory test double implementing StorageDriver for clean unit testing without external SDK mocks.
 */
export class InMemoryStorageDriver implements StorageDriver {
  files = new Map<string, { content: Buffer | string; size?: number }>()
  testResult: TestResult = { success: true, message: 'Connected to in-memory target' }

  test(): Promise<TestResult> {
    return Promise.resolve(this.testResult)
  }

  stat(filePath: string): Promise<FileStats> {
    const file = this.files.get(filePath)
    if (!file) {
      return Promise.reject(new Error(`File not found: ${filePath}`))
    }
    const size =
      file.size ??
      (typeof file.content === 'string' ? Buffer.byteLength(file.content) : file.content.length)
    return Promise.resolve({ size })
  }

  openStream(filePath: string): Promise<FileStreamResult> {
    const file = this.files.get(filePath)
    if (!file) {
      return Promise.reject(new Error(`File not found: ${filePath}`))
    }
    const stream = Readable.from([file.content])
    const size =
      file.size ??
      (typeof file.content === 'string' ? Buffer.byteLength(file.content) : file.content.length)
    return Promise.resolve({
      stream,
      contentType: 'application/octet-stream',
      contentLength: size,
    })
  }
}
