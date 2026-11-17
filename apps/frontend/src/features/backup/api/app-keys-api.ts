import type {
  AppKeyMetadata,
  AppKeyMetadataResponse,
  GlobalAppKey,
  GlobalAppKeyResponse,
  CreateAppKeyApiResponse,
  AppKeyCreateResponse,
} from '../types/app-key'
import {
  mapAppKeyResponse,
  mapGlobalAppKeyResponse,
  mapAppKeyCreateResponse,
} from '../types/app-key'
import type { ActionResult, VoidResult } from '@/lib/api-types'
import { toServiceError } from '@/lib/service-error'

export type CreateAppKeyResult = ActionResult<AppKeyCreateResponse>

export interface CreateAppKeyOptions {
  values: { label: string }
  signal?: AbortSignal
  timeout?: number
}

export interface RevokeAppKeyOptions {
  appId: number
  keyId: number
  signal?: AbortSignal
  timeout?: number
}

export async function fetchAppKeys(appId: number, signal?: AbortSignal): Promise<AppKeyMetadata[]> {
  const res = await fetch(`/api/projects/${appId}/backup-keys`, { signal })
  if (!res.ok) throw new Error('Failed to fetch keys')
  const data = (await res.json()) as AppKeyMetadataResponse[]
  return data.map(mapAppKeyResponse)
}

export async function fetchGlobalKeys(signal?: AbortSignal): Promise<GlobalAppKey[]> {
  const res = await fetch('/api/backup-keys', { signal })
  if (!res.ok) throw new Error('Failed to fetch app keys')
  const data = (await res.json()) as GlobalAppKeyResponse[]
  return data.map(mapGlobalAppKeyResponse)
}

export async function createAppKey(
  appId: number,
  options: CreateAppKeyOptions,
): Promise<CreateAppKeyResult> {
  const { values, signal, timeout = 10000 } = options

  const timeoutSignal = AbortSignal.timeout(timeout)
  const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal

  try {
    const response = await fetch(`/api/projects/${appId}/backup-keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
      signal: combinedSignal,
    })

    if (!response.ok) {
      let errorMessage = 'Something went wrong'
      let fieldErrors: Record<string, string[]> | undefined = undefined

      try {
        const errData = await response.json()
        errorMessage = errData.message || errorMessage
        fieldErrors = errData.fieldErrors
      } catch {
        errorMessage = `Request failed with status ${response.status}`
      }

      return {
        success: false,
        error: errorMessage,
        fieldErrors,
      }
    }

    const data = await response.json()

    return {
      success: true,
      data: mapAppKeyCreateResponse(data as CreateAppKeyApiResponse),
    }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      return { success: false, error: 'Request timed out' }
    }
    return toServiceError(err)
  }
}

export async function revokeAppKey(options: RevokeAppKeyOptions): Promise<VoidResult> {
  const { appId, keyId, signal, timeout = 10000 } = options

  const timeoutSignal = AbortSignal.timeout(timeout)
  const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal

  try {
    const response = await fetch(`/api/projects/${appId}/backup-keys/${keyId}`, {
      method: 'DELETE',
      signal: combinedSignal,
    })

    if (!response.ok) {
      let errorMessage = 'Failed to revoke key'
      try {
        const errData = (await response.json()) as { message?: string }
        errorMessage = errData.message || errorMessage
      } catch {
        errorMessage = `Request failed with status ${response.status}`
      }
      return { success: false, error: errorMessage }
    }

    return { success: true }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      return { success: false, error: 'Request timed out' }
    }
    return toServiceError(err)
  }
}
