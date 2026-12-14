export interface AgentKeyMetadata {
  id: number
  label: string
  key_prefix: string
  project_ids: number[] | null
  rate_limit_max: number | null
  rate_limit_window_seconds: number | null
  expires_at: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

export interface CreatedAgentKey extends AgentKeyMetadata {
  key: string
}

export interface CreateAgentKeyPayload {
  label: string
  expiresInSeconds?: number
  expiresAt?: string
  projectIds?: number[]
  rateLimitMax?: number | null
  rateLimitWindowSeconds?: number | null
}
