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
  defaultStorageTargetId: number | null
  defaultStorageTarget: {
    name: string
    status: 'active' | 'inactive'
  } | null
  backupSchedule: string | null
  verificationSchedule: string | null
}

export interface AppResponse {
  id: number
  name: string
  url: string
  description: string | null
  status: 'active' | 'inactive'
  logo_path?: string | null
  logoPath?: string | null
  tags?: string[]
  created_at?: string
  createdAt?: string
  updated_at?: string
  updatedAt?: string
  default_storage_target_id?: number | null
  defaultStorageTargetId?: number | null
  default_storage_target?: {
    name: string
    status: 'active' | 'inactive'
  } | null
  defaultStorageTarget?: {
    name: string
    status: 'active' | 'inactive'
  } | null
  backup_schedule?: string | null
  backupSchedule?: string | null
  verification_schedule?: string | null
  verificationSchedule?: string | null
}

export function mapAppResponse(app: AppResponse): App {
  return {
    id: app.id,
    name: app.name,
    url: app.url,
    description: app.description,
    status: app.status,
    logoPath: app.logoPath ?? app.logo_path ?? null,
    tags: app.tags || [],
    createdAt: app.createdAt ?? app.created_at ?? '',
    updatedAt: app.updatedAt ?? app.updated_at ?? '',
    defaultStorageTargetId: app.defaultStorageTargetId ?? app.default_storage_target_id ?? null,
    defaultStorageTarget: app.defaultStorageTarget ?? app.default_storage_target ?? null,
    backupSchedule: app.backupSchedule ?? app.backup_schedule ?? null,
    verificationSchedule: app.verificationSchedule ?? app.verification_schedule ?? null,
  }
}

export interface AppInput {
  name: string
  url: string
  description?: string
  status: 'active' | 'inactive'
  tags: string[]
  defaultStorageTargetId?: number | null
  backupSchedule?: string | null
  verificationSchedule?: string | null
}
