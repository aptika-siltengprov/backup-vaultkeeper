import { db } from '../db.js'
import type { StorageTargetResponse } from '../types/index.js'

/**
 * Lists all active (non-deleted) storage targets.
 * Secret fields are omitted entirely from the returned results.
 */
export function listStorageTargets(): StorageTargetResponse[] {
  const rows = db
    .prepare(
      `
      SELECT 
        id,
        name,
        type,
        status,
        description,
        created_at,
        updated_at,
        deleted_at,
        s3_endpoint,
        s3_region,
        s3_bucket,
        s3_path,
        local_path,
        sftp_host,
        sftp_port,
        sftp_username,
        sftp_path
      FROM storage_targets
      WHERE deleted_at IS NULL
      ORDER BY created_at DESC
      `,
    )
    .all() as StorageTargetResponse[]

  return rows
}
