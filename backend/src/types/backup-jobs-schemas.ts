import { z } from 'zod'

export const backupJobSchema = z.object({
  id: z.string().trim().min(1, 'ID is required'),
  app_id: z.number().int({ message: 'app_id must be an integer' }),
  storage_target_id: z.number().int({ message: 'storage_target_id must be an integer' }),
  triggered_by: z.enum(['manual', 'self'], {
    message: "triggered_by must be either 'manual' or 'self'",
  }),
  status: z.enum(['triggered', 'in_progress', 'success', 'failed', 'rejected'], {
    message: "status must be one of 'triggered', 'in_progress', 'success', 'failed', 'rejected'",
  }),
  triggered_at: z.string().trim().min(1, 'triggered_at is required'),
  started_at: z.string().trim().nullable().optional(),
  completed_at: z.string().trim().nullable().optional(),
  bytes_uploaded: z.number().int().nonnegative().nullable().optional(),
  duration_seconds: z.number().int().nonnegative().nullable().optional(),
  error_message: z.string().trim().nullable().optional(),
  callback_url: z
    .string()
    .trim()
    .url('Invalid callback URL format')
    .nullable()
    .optional()
    .or(z.literal('')),
  created_at: z.string().trim().min(1, 'created_at is required'),
  updated_at: z.string().trim().min(1, 'updated_at is required'),
})

export const createBackupJobSchema = z.object({
  app_id: z.number().int({ message: 'app_id must be an integer' }),
  storage_target_id: z.number().int({ message: 'storage_target_id must be an integer' }),
  triggered_by: z.enum(['manual', 'self'], {
    message: "triggered_by must be either 'manual' or 'self'",
  }),
  status: z.enum(['triggered', 'in_progress', 'success', 'failed', 'rejected'], {
    message: "status must be one of 'triggered', 'in_progress', 'success', 'failed', 'rejected'",
  }),
  triggered_at: z.string().trim().optional(),
  started_at: z.string().trim().nullable().optional(),
  completed_at: z.string().trim().nullable().optional(),
  bytes_uploaded: z.number().int().nonnegative().nullable().optional(),
  duration_seconds: z.number().int().nonnegative().nullable().optional(),
  error_message: z.string().trim().nullable().optional(),
  callback_url: z
    .string()
    .trim()
    .url('Invalid callback URL format')
    .nullable()
    .optional()
    .or(z.literal('')),
})

export const updateBackupJobStatusSchema = z.object({
  status: z.enum(['triggered', 'in_progress', 'success', 'failed', 'rejected'], {
    message: "status must be one of 'triggered', 'in_progress', 'success', 'failed', 'rejected'",
  }),
  started_at: z.string().trim().nullable().optional(),
  completed_at: z.string().trim().nullable().optional(),
  bytes_uploaded: z.number().int().nonnegative().nullable().optional(),
  duration_seconds: z.number().int().nonnegative().nullable().optional(),
  error_message: z.string().trim().nullable().optional(),
})

export type BackupJob = z.infer<typeof backupJobSchema>
export type CreateBackupJobInput = z.infer<typeof createBackupJobSchema>
export type UpdateBackupJobStatusInput = z.infer<typeof updateBackupJobStatusSchema>
