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

// ============================================================================
// Storage Target Types — Discriminated Union
// ============================================================================

interface StorageTargetBase {
  id: number
  name: string
  status: 'active' | 'inactive'
  description: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface S3StorageTarget extends StorageTargetBase {
  type: 's3'
  s3Endpoint: string
  s3Region: string | null
  s3Bucket: string
  s3AccessKey?: string
  s3SecretKey?: string
  s3Path: string | null
}

export interface LocalStorageTarget extends StorageTargetBase {
  type: 'local'
  localPath: string
}

export interface SFTPStorageTarget extends StorageTargetBase {
  type: 'sftp'
  sftpHost: string
  sftpPort: number
  sftpUsername: string
  sftpPrivateKey?: string
  sftpPassword?: string
  sftpPath: string
}

export type StorageTarget = S3StorageTarget | LocalStorageTarget | SFTPStorageTarget

export interface StorageTargetResponse {
  id: number
  name: string
  type: 's3' | 'local' | 'sftp'
  status: 'active' | 'inactive'
  description: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null

  // S3
  s3_endpoint: string | null
  s3_region: string | null
  s3_bucket: string | null
  s3_access_key?: string | null
  s3_secret_key?: string | null
  s3_path: string | null

  // Local
  local_path: string | null

  // SFTP
  sftp_host: string | null
  sftp_port: number | null
  sftp_username: string | null
  sftp_private_key?: string | null
  sftp_password?: string | null
  sftp_path: string | null
}

export function mapStorageTargetResponse(target: StorageTargetResponse): StorageTarget {
  const base = {
    id: target.id,
    name: target.name,
    status: target.status,
    description: target.description,
    createdAt: target.created_at,
    updatedAt: target.updated_at,
    deletedAt: target.deleted_at,
  }

  switch (target.type) {
    case 's3':
      if (!target.s3_endpoint) {
        throw new Error('Invalid S3 target: missing s3_endpoint')
      }
      if (!target.s3_bucket) {
        throw new Error('Invalid S3 target: missing s3_bucket')
      }
      return {
        ...base,
        type: 's3',
        s3Endpoint: target.s3_endpoint,
        s3Region: target.s3_region,
        s3Bucket: target.s3_bucket,
        s3AccessKey: target.s3_access_key ?? undefined,
        s3SecretKey: target.s3_secret_key ?? undefined,
        s3Path: target.s3_path,
      }
    case 'local':
      if (!target.local_path) {
        throw new Error('Invalid local target: missing local_path')
      }
      return {
        ...base,
        type: 'local',
        localPath: target.local_path,
      }
    case 'sftp':
      if (!target.sftp_host) {
        throw new Error('Invalid SFTP target: missing sftp_host')
      }
      if (!target.sftp_username) {
        throw new Error('Invalid SFTP target: missing sftp_username')
      }
      if (target.sftp_port === null) {
        throw new Error('Invalid SFTP target: missing sftp_port')
      }
      if (!target.sftp_path) {
        throw new Error('Invalid SFTP target: missing sftp_path')
      }
      return {
        ...base,
        type: 'sftp',
        sftpHost: target.sftp_host,
        sftpPort: target.sftp_port,
        sftpUsername: target.sftp_username,
        sftpPrivateKey: target.sftp_private_key ?? undefined,
        sftpPassword: target.sftp_password ?? undefined,
        sftpPath: target.sftp_path,
      }
  }
}

export interface StorageTargetInput {
  name: string
  type: 'local' | 's3' | 'sftp'
  status: 'active' | 'inactive'
  description?: string
  localPath?: string
  // S3
  s3Endpoint?: string
  s3Region?: string
  s3Bucket?: string
  s3AccessKey?: string
  s3SecretKey?: string
  s3Path?: string
  // SFTP
  sftpHost?: string
  sftpPort?: number
  sftpUsername?: string
  sftpPrivateKey?: string
  sftpPassword?: string
  sftpPath?: string
}

// ============================================================================
// Backup Job Types
// ============================================================================

export interface BackupJob {
  id: string
  appId: number
  storageTargetId: number
  storageTargetName: string
  triggeredBy: 'manual' | 'self' | 'scheduled'
  status: 'triggered' | 'in_progress' | 'success' | 'failed' | 'rejected'
  triggeredAt: string
  startedAt: string | null
  completedAt: string | null
  bytesUploaded: number | null
  durationSeconds: number | null
  errorMessage: string | null
  fileName: string | null
  filePath: string | null
  callbackUrl: string | null
  createdAt: string
  updatedAt: string
  appName?: string
}

export interface BackupJobResponse {
  id: string
  app_id: number
  storage_target_id: number
  triggered_by: 'manual' | 'self' | 'scheduled'
  status: 'triggered' | 'in_progress' | 'success' | 'failed' | 'rejected'
  triggered_at: string
  started_at: string | null
  completed_at: string | null
  bytes_uploaded: number | null
  duration_seconds: number | null
  error_message: string | null
  file_name: string | null
  file_path: string | null
  callback_url: string | null
  created_at: string
  updated_at: string
  storage_target_name?: string
  app_name?: string
}

export function mapBackupJobResponse(job: BackupJobResponse): BackupJob {
  return {
    id: job.id,
    appId: job.app_id,
    storageTargetId: job.storage_target_id,
    storageTargetName: job.storage_target_name || 'Unknown Target',
    appName: job.app_name,
    triggeredBy: job.triggered_by,
    status: job.status,
    triggeredAt: job.triggered_at,
    startedAt: job.started_at,
    completedAt: job.completed_at,
    bytesUploaded: job.bytes_uploaded,
    durationSeconds: job.duration_seconds,
    errorMessage: job.error_message,
    fileName: job.file_name,
    filePath: job.file_path,
    callbackUrl: job.callback_url,
    createdAt: job.created_at,
    updatedAt: job.updated_at,
  }
}

export interface DashboardStats {
  appsCount: number
  storageTargetsCount: number
  recentJobs: BackupJob[]
  jobsByStatus: {
    success: number
    failed: number
    rejected: number
    in_progress: number
  }
  activeJobsCount: number
}

export interface DashboardStatsResponse {
  apps_count: number
  storage_targets_count: number
  recent_jobs: BackupJobResponse[]
  jobs_by_status: {
    success: number
    failed: number
    rejected: number
    in_progress: number
  }
  active_jobs_count: number
}

export function mapDashboardStatsResponse(res: DashboardStatsResponse): DashboardStats {
  return {
    appsCount: res.apps_count,
    storageTargetsCount: res.storage_targets_count,
    recentJobs: res.recent_jobs.map(mapBackupJobResponse),
    jobsByStatus: res.jobs_by_status,
    activeJobsCount: res.active_jobs_count,
  }
}

// ============================================================================
// Backup File Verification Types
// ============================================================================

export interface BackupFileVerification {
  id: number
  backupJobId: string
  status: 'success' | 'failed'
  verifiedAt: string
  errorMessage: string | null
  fileSizeOnTarget: number | null
  verifiedBy: 'user' | 'system'
}

export interface BackupFileVerificationResponse {
  id: number
  backup_job_id: string
  status: 'success' | 'failed'
  verified_at: string
  error_message: string | null
  file_size_on_target: number | null
  verified_by: 'user' | 'system'
}

export function mapBackupFileVerificationResponse(
  r: BackupFileVerificationResponse,
): BackupFileVerification {
  return {
    id: r.id,
    backupJobId: r.backup_job_id,
    status: r.status,
    verifiedAt: r.verified_at,
    errorMessage: r.error_message,
    fileSizeOnTarget: r.file_size_on_target,
    verifiedBy: r.verified_by,
  }
}

// ============================================================================
// Task & Project Management Types
// ============================================================================

export interface Project {
  id: number
  name: string
  key: string
  emoji: string
  overviewMarkdown: string
  taskSeq: number
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ProjectDetails extends Project {
  activeTaskCount: number
  archivedTaskCount: number
}

export interface CreateProjectInput {
  name: string
  key: string
  emoji?: string
  overviewMarkdown?: string
}

export interface UpdateProjectInput {
  name?: string
  emoji?: string
  overviewMarkdown?: string
  archived?: boolean
}

export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'testing' | 'done'
export type TaskPriority = 'none' | 'low' | 'medium' | 'high'
export type TaskType = 'feature' | 'bug' | 'chore'
export type TaskLabelColor =
  'gray' | 'brown' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'red'

export interface TaskLabelSummary {
  id: number
  name: string
  color: TaskLabelColor
}

export interface TaskMilestoneSummary {
  id: number
  name: string
  state: 'open' | 'closed'
  targetDate: string | null
}

export interface SubtaskCounts {
  completed: number
  total: number
}

export interface TaskRecord {
  id: number
  projectId: number
  taskNumber: number
  taskKey: string
  title: string
  descriptionMarkdown: string
  status: TaskStatus
  priority: TaskPriority
  type: TaskType
  dueDate: string | null
  milestoneId: number | null
  link: string
  position: number
  archivedAt: string | null
  createdAt: string
  updatedAt: string
  labels: TaskLabelSummary[]
  milestone: TaskMilestoneSummary | null
  subtaskCounts: SubtaskCounts
}

export interface CreateTaskInput {
  title: string
  descriptionMarkdown?: string
  status?: TaskStatus
  priority?: TaskPriority
  type?: TaskType
  dueDate?: string | null
  milestoneId?: number | null
  labelIds?: number[]
  link?: string
}

export interface UpdateTaskInput {
  title?: string
  descriptionMarkdown?: string
  status?: TaskStatus
  priority?: TaskPriority
  type?: TaskType
  dueDate?: string | null
  milestoneId?: number | null
  labelIds?: number[]
  link?: string
  archived?: boolean
}

export interface ReorderTasksInput {
  status: TaskStatus
  taskIds: number[]
  sourceStatus?: TaskStatus
  sourceTaskIds?: number[]
}

export interface SubtaskRecord {
  id: number
  taskId: number
  title: string
  isDone: boolean
  position: number
  createdAt: string
  updatedAt: string
}

export interface TaskProjectSummary {
  id: number
  name: string
  key: string
  emoji: string
  archivedAt: string | null
}

export interface TaskDetailRecord extends TaskRecord {
  subtasks: SubtaskRecord[]
  project: TaskProjectSummary
}

export interface TaskWithProjectRecord extends TaskRecord {
  project: TaskProjectSummary
}

export interface TaskLabelRecord extends TaskLabelSummary {
  createdAt: string
}

export interface MilestoneRecord {
  id: number
  projectId: number
  name: string
  targetDate: string | null
  state: 'open' | 'closed'
  createdAt: string
  updatedAt: string
}

export interface MilestoneWithCounts extends MilestoneRecord {
  totalTaskCount: number
  unfinishedTaskCount: number
}

export interface CreateTaskLabelInput {
  name: string
  color?: TaskLabelColor
}

export interface UpdateTaskLabelInput {
  name?: string
  color?: TaskLabelColor
}

export interface CreateMilestoneInput {
  name: string
  targetDate?: string | null
}

export interface UpdateMilestoneInput {
  name?: string
  targetDate?: string | null
  state?: 'open' | 'closed'
  force?: boolean
}

export interface CreateSubtaskInput {
  title: string
}

export interface UpdateSubtaskInput {
  title?: string
  isDone?: boolean
}

export interface MyFocusResponse {
  today: string
  overdue: TaskWithProjectRecord[]
  inProgress: TaskWithProjectRecord[]
  dueNext7Days: TaskWithProjectRecord[]
}

export * from './uptime'
