import { db } from '../../../db.js'
import type { MultipartUploadRecord } from './backup-multipart-upload.schemas.js'

export function getMultipartUploadById(uploadId: string): MultipartUploadRecord | undefined {
  return db.prepare('SELECT * FROM backup_job_multipart_uploads WHERE id = ?').get(uploadId) as
    MultipartUploadRecord | undefined
}

export function getOpenMultipartUploadForJob(
  backupJobId: string,
): MultipartUploadRecord | undefined {
  return db
    .prepare(
      "SELECT * FROM backup_job_multipart_uploads WHERE backup_job_id = ? AND status = 'open'",
    )
    .get(backupJobId) as MultipartUploadRecord | undefined
}

export function listOrphanedOpenMultipartUploads(): Array<{
  backup_job_id: string
  storage_target_id: number
}> {
  return db
    .prepare(
      `SELECT m.backup_job_id, bj.storage_target_id
       FROM backup_job_multipart_uploads m
       INNER JOIN backup_jobs bj ON m.backup_job_id = bj.id
       WHERE m.status = 'open' AND bj.status IN ('success', 'failed', 'rejected')`,
    )
    .all() as Array<{ backup_job_id: string; storage_target_id: number }>
}

export function getCompletedMultipartUploadForJob(
  backupJobId: string,
  match: { fileName?: string | null; filePath?: string | null },
): MultipartUploadRecord | undefined {
  const column = match.fileName ? 'file_name' : match.filePath ? 'file_path' : null
  const value = match.fileName ?? match.filePath
  if (!column || !value) return undefined

  return db
    .prepare(
      `SELECT * FROM backup_job_multipart_uploads
       WHERE backup_job_id = ? AND status = 'completed' AND ${column} = ?
       ORDER BY completed_at DESC LIMIT 1`,
    )
    .get(backupJobId, value) as MultipartUploadRecord | undefined
}

export function createMultipartUploadRecord(input: {
  id: string
  backup_job_id: string
  s3_upload_id: string
  file_name: string
  file_path: string
  object_key: string
  now: string
}): MultipartUploadRecord {
  db.prepare(
    `
    INSERT INTO backup_job_multipart_uploads (
      id, backup_job_id, s3_upload_id, file_name, file_path, object_key,
      status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)
    `,
  ).run(
    input.id,
    input.backup_job_id,
    input.s3_upload_id,
    input.file_name,
    input.file_path,
    input.object_key,
    input.now,
    input.now,
  )

  return getMultipartUploadById(input.id)!
}

export function markMultipartUploadCompleted(
  uploadId: string,
  etag: string,
  bytesUploaded: number,
  now: string,
): MultipartUploadRecord {
  db.prepare(
    `
    UPDATE backup_job_multipart_uploads
    SET status = 'completed', etag = ?, bytes_uploaded = ?, updated_at = ?, completed_at = ?
    WHERE id = ?
    `,
  ).run(etag, bytesUploaded, now, now, uploadId)

  return getMultipartUploadById(uploadId)!
}

export function markMultipartUploadAborted(uploadId: string, now: string): MultipartUploadRecord {
  db.prepare(
    `
    UPDATE backup_job_multipart_uploads
    SET status = 'aborted', updated_at = ?, aborted_at = ?
    WHERE id = ?
    `,
  ).run(now, now, uploadId)

  return getMultipartUploadById(uploadId)!
}
