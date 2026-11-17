export interface AppKeyMetadata {
  id: number
  label: string
  keyPrefix: string
  lastUsedAt: string | null
  revokedAt: string | null
  createdAt: string
}

export interface AppKeyMetadataResponse {
  id: number
  label: string
  key_prefix: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

export function mapAppKeyResponse(key: AppKeyMetadataResponse): AppKeyMetadata {
  return {
    id: key.id,
    label: key.label,
    keyPrefix: key.key_prefix,
    lastUsedAt: key.last_used_at,
    revokedAt: key.revoked_at,
    createdAt: key.created_at,
  }
}

export interface GlobalAppKeyResponse {
  id: number
  label: string
  key_prefix: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
  project_id: number
  project_name: string
}

export interface GlobalAppKey {
  id: number
  label: string
  keyPrefix: string
  lastUsedAt: string | null
  revokedAt: string | null
  createdAt: string
  appId: number
  appName: string
}

export function mapGlobalAppKeyResponse(key: GlobalAppKeyResponse): GlobalAppKey {
  return {
    id: key.id,
    label: key.label,
    keyPrefix: key.key_prefix,
    lastUsedAt: key.last_used_at,
    revokedAt: key.revoked_at,
    createdAt: key.created_at,
    appId: key.project_id,
    appName: key.project_name,
  }
}

export interface CreateAppKeyApiResponse {
  id: number
  label: string
  key: string
  key_prefix: string
  created_at: string
}

export interface AppKeyCreateResponse {
  id: number
  label: string
  key: string
  keyPrefix: string
  createdAt: string
}

export function mapAppKeyCreateResponse(r: CreateAppKeyApiResponse): AppKeyCreateResponse {
  return {
    id: r.id,
    label: r.label,
    key: r.key,
    keyPrefix: r.key_prefix,
    createdAt: r.created_at,
  }
}
