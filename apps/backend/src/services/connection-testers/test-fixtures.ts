import type { StorageTargetResponse } from '../../types/index.js'

/**
 * Creates a full StorageTargetResponse with sensible defaults.
 * Override any field via the `overrides` parameter.
 *
 * @example
 * const target = createMockTarget({ type: 'sftp', sftp_host: '127.0.0.1' })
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
