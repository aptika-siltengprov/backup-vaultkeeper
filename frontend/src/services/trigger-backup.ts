import type { BackupJob, BackupJobResponse } from '@/types'
import { mapBackupJobResponse } from '@/types'

export type TriggerBackupResult =
  | { success: true; data: BackupJob }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> }

interface TriggerBackupOptions {
  signal?: AbortSignal
  timeout?: number
}

export async function triggerBackup(
  appId: number,
  storageTargetId: number,
  options: TriggerBackupOptions = {},
): Promise<TriggerBackupResult> {
  const { signal, timeout = 15000 } = options

  const timeoutSignal = AbortSignal.timeout(timeout)
  const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal

  try {
    const response = await fetch('/api/backup-jobs/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: appId,
        storage_target_id: storageTargetId,
      }),
      signal: combinedSignal,
    })

    let errorMessage = 'Something went wrong'
    let fieldErrors: Record<string, string[]> | undefined = undefined

    const contentType = response.headers.get('content-type')
    const isJson = contentType && contentType.includes('application/json')

    if (!response.ok) {
      if (isJson) {
        try {
          const errData = await response.json()
          errorMessage = errData.error_message || errData.message || errorMessage
          fieldErrors = errData.fieldErrors
        } catch {
          errorMessage = `Request failed with status ${response.status}`
        }
      } else {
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
      data: mapBackupJobResponse(data as BackupJobResponse),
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
