import type { StorageTarget, StorageTargetInput, StorageTargetResponse } from '@/types'
import { mapStorageTargetResponse } from '@/types'
import type { StorageTargetResult, TestConnectionResult } from './types'
import { STORAGE_TARGET_KEY_MAP } from './types'

// ============================================================================
// Payload Transformation (internal, but exported for testing)
// ============================================================================

export function toCreatePayload(values: StorageTargetInput): Record<string, unknown> {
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
    payload.s3_access_key = values.s3AccessKey
    payload.s3_secret_key = values.s3SecretKey
    if (values.s3Path) {
      payload.s3_path = values.s3Path
    }
  } else if (values.type === 'sftp') {
    payload.sftp_host = values.sftpHost
    payload.sftp_port = values.sftpPort
    payload.sftp_username = values.sftpUsername
    payload.sftp_private_key = values.sftpPrivateKey
    if (values.sftpPassword && values.sftpPassword.trim() !== '') {
      payload.sftp_password = values.sftpPassword
    }
    payload.sftp_path = values.sftpPath
  }

  return payload
}

export function toUpdatePayload(values: StorageTargetInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    name: values.name,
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
    if (values.sftpPassword && values.sftpPassword.trim() !== '') {
      payload.sftp_password = values.sftpPassword
    }
    payload.sftp_path = values.sftpPath
  }

  return payload
}

export function mapFieldErrors(errData: {
  message?: string
  fieldErrors?: Record<string, string[]>
}): Record<string, string[]> | undefined {
  if (!errData.fieldErrors) return undefined

  const fieldErrors: Record<string, string[]> = {}
  for (const [key, value] of Object.entries(errData.fieldErrors)) {
    const mappedKey = STORAGE_TARGET_KEY_MAP[key] || key
    fieldErrors[mappedKey] = value
  }
  return Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined
}

// ============================================================================
// Error Handling (private helpers)
// ============================================================================

async function handleJsonResponse<T>(
  res: Response,
  onSuccess: (data: unknown) => T,
  errorFallback: string,
): Promise<T | { success: false; error: string; fieldErrors?: Record<string, string[]> }> {
  if (!res.ok) {
    const errData = (await res.json().catch(() => ({}))) as {
      message?: string
      fieldErrors?: Record<string, string[]>
    }
    return {
      success: false,
      error: errData.message || errorFallback,
      fieldErrors: mapFieldErrors(errData),
    }
  }

  const data = await res.json()
  return onSuccess(data)
}

function handleRequestError(err: unknown): { success: false; error: string } {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return { success: false, error: 'Request was cancelled' }
  }
  return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
}

// ============================================================================
// Public API
// ============================================================================

export async function list(signal?: AbortSignal): Promise<StorageTarget[]> {
  const res = await fetch('/api/storage-targets', { signal })
  if (!res.ok) throw new Error('Failed to fetch storage targets')
  const data = (await res.json()) as StorageTargetResponse[]
  return data.map(mapStorageTargetResponse)
}

export async function get(id: number, signal?: AbortSignal): Promise<StorageTarget> {
  const res = await fetch(`/api/storage-targets/${id}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch storage target')
  const data = (await res.json()) as StorageTargetResponse
  return mapStorageTargetResponse(data)
}

export async function create(
  values: StorageTargetInput,
  signal?: AbortSignal,
): Promise<StorageTargetResult> {
  const payload = toCreatePayload(values)

  try {
    const res = await fetch('/api/storage-targets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })

    return await handleJsonResponse(
      res,
      (data) => ({
        success: true,
        data: mapStorageTargetResponse(data as StorageTargetResponse),
      }),
      'Something went wrong',
    )
  } catch (err: unknown) {
    return handleRequestError(err)
  }
}

export async function update(
  id: number,
  values: StorageTargetInput,
  signal?: AbortSignal,
): Promise<StorageTargetResult> {
  const payload = toUpdatePayload(values)

  try {
    const res = await fetch(`/api/storage-targets/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })

    return await handleJsonResponse(
      res,
      (data) => ({
        success: true,
        data: mapStorageTargetResponse(data as StorageTargetResponse),
      }),
      'Something went wrong',
    )
  } catch (err: unknown) {
    return handleRequestError(err)
  }
}

export async function remove(id: number, signal?: AbortSignal): Promise<StorageTargetResult> {
  try {
    const response = await fetch(`/api/storage-targets/${id}`, {
      method: 'DELETE',
      signal,
    })

    if (!response.ok) {
      const errData = (await response.json()) as { message?: string }
      return { success: false, error: errData.message || 'Failed to delete storage target' }
    }

    return { success: true, data: { id } as never }
  } catch (err: unknown) {
    return handleRequestError(err)
  }
}

export async function testConnection(
  id: number,
  signal?: AbortSignal,
): Promise<TestConnectionResult> {
  try {
    const response = await fetch(`/api/storage-targets/${id}/test`, {
      method: 'POST',
      signal,
    })

    if (!response.ok) {
      const errData = (await response.json()) as { message?: string }
      return { success: false, error: errData.message || 'Failed to test connection' }
    }

    const data = (await response.json()) as
      { success: true; message: string } | { success: false; error: string }

    if (data.success) {
      return { success: true, message: data.message }
    } else {
      return { success: false, error: data.error }
    }
  } catch (err: unknown) {
    return handleRequestError(err)
  }
}
