import type { ReactNode } from 'react'

export interface SidebarNavItem {
  title: string
  url: string
  icon: ReactNode
  isActive?: boolean
  items?: {
    title: string
    url: string
  }[]
}

export type UserResponse = {
  id: string
  name: string
  email: string
  username: string | null
  image: string | null
  emailVerified: boolean
  createdAt: string
  updatedAt: string
}

export type App = {
  id: number
  name: string
  url: string
  description: string | null
  status: 'active' | 'inactive'
  logoPath: string | null
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface AppResponse {
  id: number
  name: string
  url: string
  description: string | null
  status: 'active' | 'inactive'
  logo_path: string | null
  tags?: string[]
  created_at: string
  updated_at: string
}

export function mapAppResponse(app: AppResponse): App {
  return {
    id: app.id,
    name: app.name,
    url: app.url,
    description: app.description,
    status: app.status,
    logoPath: app.logo_path,
    tags: app.tags || [],
    createdAt: app.created_at,
    updatedAt: app.updated_at,
  }
}

export interface AppInput {
  name: string
  url: string
  description?: string
  status: 'active' | 'inactive'
  tags: string[]
}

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
  app_id: number
  app_name: string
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
    appId: key.app_id,
    appName: key.app_name,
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
