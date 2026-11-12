import type { App, Project, StorageTarget } from '@/types'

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

export interface ProjectSuccess {
  success: true
  data: Project
}

export interface ProjectError {
  success: false
  error: string
  fieldErrors?: Record<string, string[]>
}

export type ProjectResult = ProjectSuccess | ProjectError

export interface DeleteProjectSuccess {
  success: true
}

export interface DeleteProjectError {
  success: false
  error: string
}

export type DeleteProjectResult = DeleteProjectSuccess | DeleteProjectError

import type { TaskRecord } from '@/types'

export interface TaskSuccess {
  success: true
  data: TaskRecord
}

export interface TaskError {
  success: false
  error: string
  fieldErrors?: Record<string, string[]>
}

export type TaskResult = TaskSuccess | TaskError

export interface ReorderTasksSuccess {
  success: true
}

export interface ReorderTasksError {
  success: false
  error: string
}

export type ReorderTasksResult = ReorderTasksSuccess | ReorderTasksError

export interface ArchiveDoneSuccess {
  success: true
  archivedCount: number
}

export interface ArchiveDoneError {
  success: false
  error: string
}

export type ArchiveDoneResult = ArchiveDoneSuccess | ArchiveDoneError

import type { MilestoneRecord, SubtaskRecord, TaskLabelRecord } from '@/types'

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> }

export type VoidResult = { success: true } | { success: false; error: string }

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
