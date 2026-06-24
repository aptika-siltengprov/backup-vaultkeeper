import { z } from 'zod'

export const backupFileVerificationSchema = z.object({
  id: z.number().int(),
  backup_job_id: z.string().trim().min(1),
  status: z.enum(['success', 'failed']),
  verified_at: z.string().trim().min(1),
  error_message: z.string().trim().nullable().optional(),
  file_size_on_target: z.number().int().nonnegative().nullable().optional(),
  verified_by: z.enum(['user', 'system']),
})

export type BackupFileVerification = z.infer<typeof backupFileVerificationSchema>
