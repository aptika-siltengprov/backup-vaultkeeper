import type { CreateAppKeyApiResponse, AppKeyCreateResponse } from '@/types'
import { mapAppKeyCreateResponse } from '@/types'

export type CreateAppKeyResult =
  | { success: true; data: AppKeyCreateResponse }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> }

interface CreateAppKeyOptions {
  values: { label: string }
  signal?: AbortSignal
  timeout?: number
}

export async function createAppKey(
  appId: number,
  options: CreateAppKeyOptions,
): Promise<CreateAppKeyResult> {
  const { values, signal, timeout = 10000 } = options

  const timeoutSignal = AbortSignal.timeout(timeout)
  const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal

  try {
    const response = await fetch(`/api/apps/${appId}/keys`, {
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
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      return { success: false, error: 'Request timed out' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
