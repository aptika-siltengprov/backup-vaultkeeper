import { z } from 'zod'
import { GIT_CREDENTIAL_SECRET_MASK } from '../types/git-credential-types'

function isMaskedGitCredentialToken(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === GIT_CREDENTIAL_SECRET_MASK) return true
  return /^[•*]+$/.test(trimmed)
}

const allowedOriginSchema = z
  .string()
  .trim()
  .min(1, 'Allowed origin is required')
  .max(500, 'Allowed origin must be 500 characters or fewer')

export const createGitCredentialFormSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Label is required')
    .max(120, 'Label must be 120 characters or fewer'),
  allowedOrigin: allowedOriginSchema,
  username: z.string().trim().max(120, 'Username must be 120 characters or fewer'),
  token: z
    .string()
    .trim()
    .min(1, 'Token is required')
    .max(1000, 'Token must be 1000 characters or fewer')
    .refine((val) => !isMaskedGitCredentialToken(val), {
      message: 'Token cannot be the masked placeholder',
    }),
})

export const updateGitCredentialFormSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Label is required')
    .max(120, 'Label must be 120 characters or fewer'),
  allowedOrigin: allowedOriginSchema,
  username: z.string().trim().max(120, 'Username must be 120 characters or fewer'),
  token: z.string().trim().max(1000, 'Token must be 1000 characters or fewer'),
})

export type CreateGitCredentialFormValues = z.infer<typeof createGitCredentialFormSchema>
export type UpdateGitCredentialFormValues = z.infer<typeof updateGitCredentialFormSchema>
