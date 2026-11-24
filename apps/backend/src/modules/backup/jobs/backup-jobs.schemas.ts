import { z } from 'zod'

export const BACKUP_FAILURE_REASONS = [
  'startup_timeout',
  'lease_expired',
  'verification_failed',
  'client_reported',
  'trigger_rejected',
  'concurrency_conflict',
  'cancelled',
] as const

export const backupFailureReasonSchema = z.enum(BACKUP_FAILURE_REASONS)
export type BackupFailureReason = z.infer<typeof backupFailureReasonSchema>

export const backupJobSchema = z.object({
  id: z.string().trim().min(1, 'ID is required'),
  app_id: z.number().int({ message: 'app_id must be an integer' }),
  storage_target_id: z.number().int({ message: 'storage_target_id must be an integer' }),
  triggered_by: z.enum(['manual', 'self', 'scheduled'], {
    message: "triggered_by must be one of 'manual', 'self', or 'scheduled'",
  }),
  status: z.enum(['triggered', 'in_progress', 'success', 'failed', 'rejected'], {
    message: "status must be one of 'triggered', 'in_progress', 'success', 'failed', 'rejected'",
  }),
  triggered_at: z.string().trim().min(1, 'triggered_at is required'),
  started_at: z.string().trim().nullable().optional(),
  completed_at: z.string().trim().nullable().optional(),
  bytes_uploaded: z.number().int().nonnegative().nullable().optional(),
  duration_seconds: z.number().nonnegative().nullable().optional(),
  error_message: z.string().trim().nullable().optional(),
  failure_reason: backupFailureReasonSchema.nullable().optional(),
  file_name: z.string().trim().nullable().optional(),
  file_path: z.string().trim().nullable().optional(),
  sha256: z.string().trim().nullable().optional(),
  callback_url: z
    .string()
    .trim()
    .url('Invalid callback URL format')
    .nullable()
    .optional()
    .or(z.literal('')),
  lease_expires_at: z.string().trim().nullable().optional(),
  created_at: z.string().trim().min(1, 'created_at is required'),
  updated_at: z.string().trim().min(1, 'updated_at is required'),
})

export const backupJobResponseSchema = backupJobSchema.extend({
  storage_target_name: z.string().trim().min(1, 'storage_target_name is required'),
})

export type BackupJobResponseSchema = z.infer<typeof backupJobResponseSchema>

export const createBackupJobSchema = z.object({
  id: z.string().trim().min(1).optional(),
  app_id: z.number().int({ message: 'app_id must be an integer' }).optional().nullable(),
  project_id: z.number().int({ message: 'project_id must be an integer' }).optional().nullable(),
  storage_target_id: z.number().int({ message: 'storage_target_id must be an integer' }),
  triggered_by: z.enum(['manual', 'self', 'scheduled'], {
    message: "triggered_by must be one of 'manual', 'self', or 'scheduled'",
  }),
  status: z.enum(['triggered', 'in_progress', 'success', 'failed', 'rejected'], {
    message: "status must be one of 'triggered', 'in_progress', 'success', 'failed', 'rejected'",
  }),
  triggered_at: z.string().trim().optional(),
  started_at: z.string().trim().nullable().optional(),
  completed_at: z.string().trim().nullable().optional(),
  bytes_uploaded: z.number().int().nonnegative().nullable().optional(),
  duration_seconds: z.number().nonnegative().nullable().optional(),
  error_message: z.string().trim().nullable().optional(),
  failure_reason: backupFailureReasonSchema.nullable().optional(),
  file_name: z.string().trim().nullable().optional(),
  file_path: z.string().trim().nullable().optional(),
  sha256: z.string().trim().nullable().optional(),
  callback_url: z
    .string()
    .trim()
    .url('Invalid callback URL format')
    .nullable()
    .optional()
    .or(z.literal('')),
  lease_expires_at: z.string().trim().nullable().optional(),
  idempotency_key: z.string().trim().min(1).max(128).nullable().optional(),
})

export const updateBackupJobStatusSchema = z.object({
  status: z.enum(['triggered', 'in_progress', 'success', 'failed', 'rejected'], {
    message: "status must be one of 'triggered', 'in_progress', 'success', 'failed', 'rejected'",
  }),
  started_at: z.string().trim().nullable().optional(),
  completed_at: z.string().trim().nullable().optional(),
  bytes_uploaded: z.number().int().nonnegative().nullable().optional(),
  duration_seconds: z.number().nonnegative().nullable().optional(),
  error_message: z.string().trim().nullable().optional(),
  failure_reason: backupFailureReasonSchema.nullable().optional(),
  file_name: z.string().trim().nullable().optional(),
  file_path: z.string().trim().nullable().optional(),
  sha256: z.string().trim().nullable().optional(),
})

export const triggerBackupSchema = z.object({
  app_id: z.number().int({ message: 'app_id must be an integer' }),
  storage_target_id: z.number().int({ message: 'storage_target_id must be an integer' }).optional(),
})

export type TriggerBackupInput = z.infer<typeof triggerBackupSchema>

export type BackupJob = z.infer<typeof backupJobSchema>
export type CreateBackupJobInput = z.infer<typeof createBackupJobSchema>
export type UpdateBackupJobStatusInput = z.infer<typeof updateBackupJobStatusSchema>

export const startSelfBackupSchema = z.object({
  storage_target_id: z.number().int({ message: 'storage_target_id must be an integer' }).optional(),
})

export const resultCallbackSchema = z
  .object({
    status: z.enum(['success', 'failed'], {
      message: "status must be either 'success' or 'failed'",
    }),
    bytes_uploaded: z.number().int().nonnegative().optional().nullable(),
    duration_seconds: z.number().nonnegative().optional().nullable(),
    error_message: z.string().trim().optional().nullable(),
    file_name: z
      .string()
      .trim()
      .refine(
        (name) =>
          name.length > 0 &&
          name !== '.' &&
          name !== '..' &&
          !name.includes('/') &&
          !name.includes('\\') &&
          !name.includes('\0'),
        'file_name must be a valid basename without path separators or traversal segments',
      )
      .optional()
      .nullable(),
    file_path: z.string().trim().optional().nullable(),
    sha256: z
      .string()
      .trim()
      .regex(/^[0-9a-fA-F]{64}$/, 'sha256 must be a 64-character hex string')
      .optional()
      .nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'success') {
      if (!data.file_name || data.file_name.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'file_name is required when status is success',
          path: ['file_name'],
        })
      }
      if (typeof data.bytes_uploaded !== 'number' || data.bytes_uploaded <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'bytes_uploaded must be greater than 0 when status is success',
          path: ['bytes_uploaded'],
        })
      }
    }
    if (data.status === 'failed') {
      if (!data.error_message || data.error_message.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'error_message is required when status is failed',
          path: ['error_message'],
        })
      }
    }
  })

export const uploadUrlRequestSchema = z.object({
  file_name: z.string().trim().min(1, 'file_name is required'),
  content_type: z.string().trim().min(1).optional(),
  content_length: z.number().int().positive('content_length must be a positive integer').optional(),
  sha256: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{64}$/, 'sha256 must be a 64-character hex string')
    .optional(),
})

export type UploadUrlRequestInput = z.infer<typeof uploadUrlRequestSchema>

export const credentialS3Schema = z.object({
  type: z.literal('s3'),
  s3_endpoint: z.string().trim().min(1, 's3_endpoint is required'),
  s3_region: z.string().trim().nullable().optional(),
  s3_bucket: z.string().trim().min(1, 's3_bucket is required'),
  s3_access_key: z.string().trim().min(1, 's3_access_key is required'),
  s3_secret_key: z.string().trim().min(1, 's3_secret_key is required'),
  s3_path: z.string().trim().nullable().optional(),
})

export const credentialLocalSchema = z.object({
  type: z.literal('local'),
  local_path: z.string().trim().min(1, 'local_path is required'),
})

export const credentialSftpSchema = z.object({
  type: z.literal('sftp'),
  sftp_host: z.string().trim().min(1, 'sftp_host is required'),
  sftp_port: z.number().int(),
  sftp_username: z.string().trim().min(1, 'sftp_username is required'),
  sftp_private_key: z.string().trim().nullable().optional(),
  sftp_password: z.string().trim().nullable().optional(),
  sftp_path: z.string().trim().min(1, 'sftp_path is required'),
})

export const credentialResponseSchema = z.discriminatedUnion('type', [
  credentialS3Schema,
  credentialLocalSchema,
  credentialSftpSchema,
])
