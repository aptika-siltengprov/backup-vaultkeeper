import type { AppResult } from '@/services/types'

interface DeleteAppOptions {
  appId: number
  signal?: AbortSignal
}

export async function deleteApp(options: DeleteAppOptions): Promise<AppResult> {
  const { appId, signal } = options

  try {
    const response = await fetch(`/api/apps/${appId}`, {
      method: 'DELETE',
      signal,
    })

    if (!response.ok) {
      const errData = (await response.json()) as { message?: string }
      return { success: false, error: errData.message || 'Failed to delete app' }
    }

    return { success: true, data: { id: appId } as never }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
