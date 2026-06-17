import type { CreateAppKeyApiResponse, AppKeyCreateResponse } from '@/types'
import { mapAppKeyCreateResponse } from '@/types'

export type CreateAppKeyResult =
  | { success: true; data: AppKeyCreateResponse }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> }

interface CreateAppKeyOptions {
  values: { label: string }
  signal?: AbortSignal
}

export async function createAppKey(
  appId: number,
  options: CreateAppKeyOptions,
): Promise<CreateAppKeyResult> {
  const { values, signal } = options

  try {
    const response = await fetch(`/api/apps/${appId}/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
      signal,
    })

    const data = await response.json()

    if (!response.ok) {
      const errData = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: errData.message || 'Something went wrong',
        fieldErrors: errData.fieldErrors,
      }
    }

    return {
      success: true,
      data: mapAppKeyCreateResponse(data as CreateAppKeyApiResponse),
    }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
