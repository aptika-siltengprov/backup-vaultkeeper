import type { RevokeAppKeyResult } from '@/services/types'

interface RevokeAppKeyOptions {
  appId: number
  keyId: number
  signal?: AbortSignal
  timeout?: number
}

export async function revokeAppKey(options: RevokeAppKeyOptions): Promise<RevokeAppKeyResult> {
  const { appId, keyId, signal, timeout = 10000 } = options

  const timeoutSignal = AbortSignal.timeout(timeout)
  const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal

  try {
    const response = await fetch(`/api/apps/${appId}/keys/${keyId}`, {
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

    return { success: true, data: { message: 'Key revoked successfully' } }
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
