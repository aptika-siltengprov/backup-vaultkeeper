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
  logo_path: string | null
  tags?: string[]
  created_at: string
  updated_at: string
  default_storage_target_id?: number | null
  default_storage_target?: {
    name: string
    status: 'active' | 'inactive'
  } | null
  backup_schedule?: string | null
  verification_schedule?: string | null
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
    defaultStorageTargetId:
      app.default_storage_target_id !== undefined ? app.default_storage_target_id : null,
    defaultStorageTarget: app.default_storage_target || null,
    backupSchedule: app.backup_schedule !== undefined ? app.backup_schedule : null,
    verificationSchedule:
      app.verification_schedule !== undefined ? app.verification_schedule : null,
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
