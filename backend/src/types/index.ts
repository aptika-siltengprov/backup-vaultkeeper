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

export interface StorageTargetResponse {
  id: number
  name: string
  type: 's3' | 'local' | 'sftp'
  status: 'active' | 'inactive'
  description: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null

  // S3 fields
  s3_endpoint: string | null
  s3_region: string | null
  s3_bucket: string | null
  s3_access_key?: string | null
  s3_secret_key?: string | null
  s3_path: string | null

  // Local fields
  local_path: string | null

  // SFTP fields
  sftp_host: string | null
  sftp_port: number | null
  sftp_username: string | null
  sftp_private_key?: string | null
  sftp_password?: string | null
  sftp_path: string | null
}

export interface BackupJobResponse {
  id: string
  app_id: number
  storage_target_id: number
  triggered_by: 'manual' | 'self'
  status: 'triggered' | 'in_progress' | 'success' | 'failed' | 'rejected'
  triggered_at: string
  started_at: string | null
  completed_at: string | null
  bytes_uploaded: number | null
  duration_seconds: number | null
  error_message: string | null
  callback_url: string | null
  created_at: string
  updated_at: string
}

export interface BackupJobWithTargetResponse extends BackupJobResponse {
  storage_target_name: string
}

export interface DashboardBackupJobResponse extends BackupJobResponse {
  app_name: string
  storage_target_name: string
}

export interface DashboardStatsResponse {
  apps_count: number
  storage_targets_count: number
  recent_jobs: DashboardBackupJobResponse[]
  jobs_by_status: {
    success: number
    failed: number
    rejected: number
    in_progress: number
  }
  active_jobs_count: number
}
