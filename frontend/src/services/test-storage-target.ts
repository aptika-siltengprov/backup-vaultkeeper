import type { TestConnectionResult } from '@/services/types'

interface TestStorageTargetOptions {
  id: number
  signal?: AbortSignal
}

export async function testStorageTarget(
  options: TestStorageTargetOptions,
): Promise<TestConnectionResult> {
  const { id, signal } = options

  try {
    const response = await fetch(`/api/storage-targets/${id}/test`, {
      method: 'POST',
      signal,
    })

    if (!response.ok) {
      const errData = (await response.json()) as { message?: string }
      return { success: false, error: errData.message || 'Failed to test connection' }
    }

    const data = (await response.json()) as { success: boolean; message: string }
    return { success: true, message: data.message }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
