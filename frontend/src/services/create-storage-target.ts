import type { StorageTargetInput, StorageTargetResponse } from '@/types'
import { mapStorageTargetResponse } from '@/types'
import type { StorageTargetResult } from './types'

interface CreateStorageTargetOptions {
  values: StorageTargetInput
  signal?: AbortSignal
}

export async function createStorageTarget(
  options: CreateStorageTargetOptions,
): Promise<StorageTargetResult> {
  const { values, signal } = options

  // Map values camelCase -> snake_case
  const payload = {
    name: values.name,
    type: values.type,
    status: values.status,
    description: values.description,
    local_path: values.localPath,
  }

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
      const fieldErrors: Record<string, string[]> = {}
      if (errData.fieldErrors) {
        for (const [key, value] of Object.entries(errData.fieldErrors)) {
          if (key === 'local_path') {
            fieldErrors.localPath = value
          } else {
            fieldErrors[key] = value
          }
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
