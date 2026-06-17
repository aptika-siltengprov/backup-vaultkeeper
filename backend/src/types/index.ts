export interface HealthResponse {
  status: 'ok' | 'error'
  uptime: number
  timestamp: string
}

export interface AuthConfigResponse {
  mode: 'password' | 'full'
}

export interface UserResponse {
  id: string
  name: string
  email: string
  username: string | null
  image: string | null
  emailVerified: boolean
  createdAt: string
  updatedAt: string
}

export interface AppKeyRow {
  id: number
  app_id: number
  label: string
  key_hash: string
  key_prefix: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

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
