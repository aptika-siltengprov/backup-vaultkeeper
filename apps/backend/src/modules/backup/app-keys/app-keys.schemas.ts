import { z } from 'zod'

export const createAppKeySchema = z.object({
  label: z
    .string({ message: 'Label is required' })
    .trim()
    .min(1, 'Label must not be empty')
    .max(50, 'Label must not exceed 50 characters'),
})

export type CreateAppKeyInput = z.infer<typeof createAppKeySchema>

export interface CreateAppKeyResponse {
  id: number
  label: string
  key: string
  key_prefix: string
  created_at: string
}

export interface AppKeyMetadataResponse {
  id: number
  label: string
  key_prefix: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

export interface GlobalAppKeyResponse {
  id: number
  label: string
  key_prefix: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
  app_id: number
  app_name: string
}
