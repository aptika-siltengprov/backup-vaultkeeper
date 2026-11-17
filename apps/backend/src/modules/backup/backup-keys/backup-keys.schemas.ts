import { z } from 'zod'

export const createBackupKeySchema = z.object({
  label: z
    .string({ error: 'Label is required' })
    .trim()
    .min(1, 'Label must not be empty')
    .max(100, 'Label must be at most 100 characters'),
})

export type CreateBackupKeyInput = z.infer<typeof createBackupKeySchema>

export interface CreateBackupKeyResponse {
  id: number
  project_id: number
  label: string
  key: string
  key_prefix: string
  created_at: string
}

export interface BackupKeyMetadataResponse {
  id: number
  project_id: number
  label: string
  key_prefix: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

export interface GlobalBackupKeyResponse extends BackupKeyMetadataResponse {
  project_name: string
  project_key: string
}
