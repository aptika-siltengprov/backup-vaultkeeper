import type { AppResult } from '@/services/types'

interface RevokeAppKeyOptions {
  appId: number
  keyId: number
  signal?: AbortSignal
}

export async function revokeAppKey(options: RevokeAppKeyOptions): Promise<AppResult> {
  const { appId, keyId, signal } = options

  try {
    const response = await fetch(`/api/apps/${appId}/keys/${keyId}`, {
      method: 'DELETE',
      signal,
    })

    if (!response.ok) {
      const errData = (await response.json()) as { message?: string }
      return { success: false, error: errData.message || 'Failed to revoke key' }
    }

    return { success: true, data: { id: appId } as never }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
