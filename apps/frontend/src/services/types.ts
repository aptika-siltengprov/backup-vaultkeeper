import type {
  App,
  MilestoneRecord,
  Project,
  StorageTarget,
  SubtaskRecord,
  TaskLabelRecord,
  TaskRecord,
} from '@/types'

export const STORAGE_TARGET_KEY_MAP: Record<string, string> = {
  local_path: 'localPath',
  s3_endpoint: 's3Endpoint',
  s3_region: 's3Region',
  s3_bucket: 's3Bucket',
  s3_access_key: 's3AccessKey',
  s3_secret_key: 's3SecretKey',
  s3_path: 's3Path',
  sftp_host: 'sftpHost',
  sftp_port: 'sftpPort',
  sftp_username: 'sftpUsername',
  sftp_private_key: 'sftpPrivateKey',
  sftp_password: 'sftpPassword',
  sftp_path: 'sftpPath',
}

export interface AppSuccess {
  success: true
  data: App
}

export interface AppError {
  success: false
  error: string
  fieldErrors?: Record<string, string[]>
}

export type AppResult = AppSuccess | AppError

export interface RevokeAppKeySuccess {
  success: true
  data: { message: string }
}

export interface RevokeAppKeyError {
  success: false
  error: string
}

export type RevokeAppKeyResult = RevokeAppKeySuccess | RevokeAppKeyError

export interface StorageTargetSuccess {
  success: true
  data: StorageTarget
}

export interface StorageTargetError {
  success: false
  error: string
  fieldErrors?: Record<string, string[]>
}

export type StorageTargetResult = StorageTargetSuccess | StorageTargetError

export interface TestConnectionSuccess {
  success: true
  message: string
}

export interface TestConnectionError {
  success: false
  error: string
}

export type TestConnectionResult = TestConnectionSuccess | TestConnectionError

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> }

export type VoidResult = { success: true } | { success: false; error: string }

export type ProjectResult = ActionResult<Project>
export type DeleteProjectResult = VoidResult
export type TaskResult = ActionResult<TaskRecord>
export type ReorderTasksResult = VoidResult

export type ArchiveDoneResult =
  { success: true; archivedCount: number } | { success: false; error: string }

export type TaskLabelResult = ActionResult<TaskLabelRecord>
export type MilestoneResult = ActionResult<MilestoneRecord>
export type SubtaskResult = ActionResult<SubtaskRecord>
export type UpdateMilestoneResult =
  | { success: true; data: MilestoneRecord }
  | {
      success: false
      error: string
      fieldErrors?: Record<string, string[]>
      unfinishedTaskCount?: number
    }

export interface MutationSuccess<T> {
  success: true
  data: T
}

export interface MutationError {
  success: false
  error: string
  fieldErrors?: Record<string, string[]>
}

export type MutationResult<T> = MutationSuccess<T> | MutationError
