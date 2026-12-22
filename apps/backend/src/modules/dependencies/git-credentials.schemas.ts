import { z } from 'zod'
import { AppError } from '../../utils/app-error.js'

export const GIT_CREDENTIAL_SECRET_MASK = '••••••••'

export function isMaskedGitCredentialToken(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === GIT_CREDENTIAL_SECRET_MASK) return true
  return /^[•*]+$/.test(trimmed)
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

export function normalizeGitCredentialOrigin(raw: string): string {
  if (hasControlChars(raw)) {
    throw new Error('Allowed origin must not contain control characters')
  }
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new Error('Allowed origin is required')
  }
  if (trimmed.includes('\\')) {
    throw new Error('Allowed origin must not contain backslashes')
  }
  if (trimmed.includes('@')) {
    throw new Error('Allowed origin must not contain embedded credentials')
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
  let parsed: URL
  try {
    parsed = new URL(hasScheme ? trimmed : `https://${trimmed}`)
  } catch {
    throw new Error(
      'Allowed origin must be a valid HTTPS origin or hostname (e.g. github.com or https://git.internal:8443)',
    )
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Allowed origin must use the https:// scheme')
  }
  if (parsed.username || parsed.password) {
    throw new Error('Allowed origin must not contain embedded credentials')
  }
  if (parsed.pathname && parsed.pathname !== '/') {
    throw new Error('Allowed origin must not contain a path')
  }
  if (parsed.search || parsed.hash) {
    throw new Error('Allowed origin must not contain query parameters or fragments')
  }
  if (!parsed.hostname) {
    throw new Error('Allowed origin must include a valid hostname')
  }

  return parsed.origin
}

export function assertGitCredentialMatchesRepoUrl(
  repoUrl: string,
  allowedOrigin: string | null | undefined,
): void {
  let parsed: URL
  try {
    parsed = new URL(repoUrl.trim())
  } catch {
    throw new AppError('Repository URL must be a valid HTTPS URL when using a Git credential', 400)
  }

  if (parsed.protocol !== 'https:') {
    throw new AppError(
      'Git credentials can only be used with https:// repository URLs (plaintext http:// is rejected)',
      400,
    )
  }

  if (!allowedOrigin) {
    throw new AppError(
      'Git credential has no allowed_origin configured. Edit the credential to set its HTTPS allowed_origin before using it.',
      400,
    )
  }

  if (parsed.origin !== allowedOrigin) {
    throw new AppError(
      `Repository origin ${parsed.origin} does not match Git credential allowed_origin ${allowedOrigin}`,
      400,
    )
  }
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
