import type { StorageTargetInput, StorageTargetResponse } from '@/types'
import { mapStorageTargetResponse } from '@/types'
import type { StorageTargetResult } from './types'
import { toCreatePayload, mapFieldErrors } from './storage-target-payload'

interface CreateStorageTargetOptions {
  values: StorageTargetInput
  signal?: AbortSignal
}

export async function createStorageTarget(
  options: CreateStorageTargetOptions,
): Promise<StorageTargetResult> {
  const { values, signal } = options

  const payload = toCreatePayload(values)

  try {
    const res = await fetch('/api/storage-targets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal,
    })

    const data = await res.json()

    if (!res.ok) {
      const errData = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: errData.message || 'Something went wrong',
        fieldErrors: mapFieldErrors(errData),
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
