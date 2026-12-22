import { z } from 'zod'
import { normalizeGitCredentialOrigin } from './git-origin.js'

export const GIT_CREDENTIAL_SECRET_MASK = '••••••••'

export function isMaskedGitCredentialToken(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === GIT_CREDENTIAL_SECRET_MASK) return true
  return /^[•*]+$/.test(trimmed)
}

const allowedOriginSchema = z
  .string()
  .max(500, 'Allowed origin must be 500 characters or fewer')
  .superRefine((val, ctx) => {
    try {
      normalizeGitCredentialOrigin(val)
    } catch (err) {
      ctx.addIssue({
        code: 'custom',
        message: err instanceof Error ? err.message : 'Invalid allowed origin',
      })
    }
  })
  .transform((val) => normalizeGitCredentialOrigin(val))

const optionalUsernameSchema = z
  .string()
  .trim()
  .max(120, 'Username must be 120 characters or fewer')
  .transform((val) => (val === '' ? null : val))
  .nullable()
  .optional()

export const createGitCredentialSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Label is required')
    .max(120, 'Label must be 120 characters or fewer'),
  username: optionalUsernameSchema,
  allowed_origin: allowedOriginSchema,
  token: z
    .string()
    .trim()
    .min(1, 'Token is required')
    .max(1000, 'Token must be 1000 characters or fewer')
    .refine((val) => !isMaskedGitCredentialToken(val), {
      message: 'Token cannot be the masked placeholder',
    }),
})

export const updateGitCredentialSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1, 'Label is required')
      .max(120, 'Label must be 120 characters or fewer')
      .optional(),
    username: optionalUsernameSchema,
    allowed_origin: allowedOriginSchema.optional(),
    token: z
      .string()
      .trim()
      .min(1, 'Token cannot be empty')
      .max(1000, 'Token must be 1000 characters or fewer')
      .optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  })

export type CreateGitCredentialInput = z.infer<typeof createGitCredentialSchema>
export type UpdateGitCredentialInput = z.infer<typeof updateGitCredentialSchema>

export interface GitCredentialRecord {
  id: number
  label: string
  username: string | null
  allowed_origin: string | null
  has_token: true
  token_masked: string
  created_at: string
  updated_at: string
}

export interface DecryptedGitCredential {
  id: number
  label: string
  username: string | null
  allowed_origin: string | null
  token: string
}
