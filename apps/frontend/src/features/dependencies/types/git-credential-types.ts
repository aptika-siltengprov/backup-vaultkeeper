export const GIT_CREDENTIAL_SECRET_MASK = '••••••••'

export interface RawGitCredentialResponse {
  id: number
  label: string
  username: string | null
  allowed_origin: string | null
  has_token: boolean
  token_masked: string
  created_at: string
  updated_at: string
}

export interface GitCredential {
  id: number
  label: string
  username: string | null
  allowedOrigin: string | null
  hasToken: boolean
  tokenMasked: string
  createdAt: string
  updatedAt: string
}

export function mapGitCredentialResponse(raw: RawGitCredentialResponse): GitCredential {
  return {
    id: raw.id,
    label: raw.label,
    username: raw.username,
    allowedOrigin: raw.allowed_origin,
    hasToken: raw.has_token,
    tokenMasked: raw.token_masked,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  }
}
