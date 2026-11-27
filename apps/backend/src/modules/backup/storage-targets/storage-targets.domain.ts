import type { StorageTargetResponse } from './storage-targets.schemas.js'
import { AppError } from '../../../utils/app-error.js'

export const ENABLED_STORAGE_TARGET_TYPES = ['s3', 'local'] as const
export type EnabledStorageTargetType = (typeof ENABLED_STORAGE_TARGET_TYPES)[number]

export function isStorageTargetTypeEnabled(type: string): type is EnabledStorageTargetType {
  return (ENABLED_STORAGE_TARGET_TYPES as readonly string[]).includes(type)
}

export function assertStorageTargetTypeEnabled(type: string): void {
  if (!isStorageTargetTypeEnabled(type)) {
    throw new AppError(`Storage target type '${type}' is currently disabled`, 400)
  }
}

export function maskSecret(
  value: string | null | undefined,
  type: 's3_access_key' | 's3_secret_key' | 'sftp_private_key' | 'sftp_password',
): string | undefined {
  if (!value) return undefined
  if (type === 's3_access_key') {
    if (value.length <= 4) {
      return '*'.repeat(value.length)
    }
    return '*'.repeat(value.length - 4) + value.slice(-4)
  }
  if (type === 's3_secret_key' || type === 'sftp_password') {
    return '••••••••'
  }
  if (type === 'sftp_private_key') {
    const firstLine = value.split('\n')[0]
    return firstLine + '...'
  }
  return undefined
}

/** Remove secret fields that do not belong to the Storage Target's type. */
export function stripIrrelevantTargetFields(
  row: StorageTargetResponse,
  type: string,
): StorageTargetResponse {
  if (type === 's3') {
    delete row.sftp_private_key
    delete row.sftp_password
  } else if (type === 'sftp') {
    delete row.s3_access_key
    delete row.s3_secret_key
  } else {
    delete row.s3_access_key
    delete row.s3_secret_key
    delete row.sftp_private_key
    delete row.sftp_password
  }

  return row
}

export function applyTypeConditionalMasks(
  row: StorageTargetResponse,
  type: string,
): StorageTargetResponse {
  if (type === 's3') {
    row.s3_access_key = maskSecret(row.s3_access_key, 's3_access_key')
    row.s3_secret_key = maskSecret(row.s3_secret_key, 's3_secret_key')
  } else if (type === 'sftp') {
    row.sftp_private_key = maskSecret(row.sftp_private_key, 'sftp_private_key')
    row.sftp_password = maskSecret(row.sftp_password, 'sftp_password')
  }

  return stripIrrelevantTargetFields(row, type)
}
