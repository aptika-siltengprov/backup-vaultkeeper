import type { StorageTargetInput, StorageTargetResponse } from '@/types'
import { mapStorageTargetResponse } from '@/types'
import type { StorageTargetResult } from './types'

interface UpdateStorageTargetOptions {
  id: number
  values: StorageTargetInput
  signal?: AbortSignal
}

export async function updateStorageTarget(
  options: UpdateStorageTargetOptions,
): Promise<StorageTargetResult> {
  const { id, values, signal } = options

  const payload: Record<string, unknown> = {
    name: values.name,
    type: values.type,
    status: values.status,
    description: values.description,
  }

  if (values.type === 'local') {
    payload.local_path = values.localPath
  } else if (values.type === 's3') {
    payload.s3_endpoint = values.s3Endpoint
    if (values.s3Region) {
      payload.s3_region = values.s3Region
    }
    payload.s3_bucket = values.s3Bucket
    if (values.s3AccessKey && values.s3AccessKey.trim() !== '') {
      payload.s3_access_key = values.s3AccessKey
    }
    if (values.s3SecretKey && values.s3SecretKey.trim() !== '') {
      payload.s3_secret_key = values.s3SecretKey
    }
    if (values.s3Path) {
      payload.s3_path = values.s3Path
    }
  } else if (values.type === 'sftp') {
    payload.sftp_host = values.sftpHost
    payload.sftp_port = values.sftpPort
    payload.sftp_username = values.sftpUsername
    if (values.sftpPrivateKey && values.sftpPrivateKey.trim() !== '') {
      payload.sftp_private_key = values.sftpPrivateKey
    }
    payload.sftp_path = values.sftpPath
  }

  try {
    const res = await fetch(`/api/storage-targets/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal,
    })

    const data = await res.json()

    if (!res.ok) {
      const errData = data as { message?: string; fieldErrors?: Record<string, string[]> }
      const fieldErrors: Record<string, string[]> = {}

      const keyMap: Record<string, string> = {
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
        sftp_path: 'sftpPath',
      }

      if (errData.fieldErrors) {
        for (const [key, value] of Object.entries(errData.fieldErrors)) {
          const mappedKey = keyMap[key] || key
          fieldErrors[mappedKey] = value
        }
      }
      return {
        success: false,
        error: errData.message || 'Something went wrong',
        fieldErrors: Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
      }
    }

    return {
      success: true,
      data: mapStorageTargetResponse(data as StorageTargetResponse),
    }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
