import type {
  BackupJob,
  BackupJobResponse,
  BackupFileVerification,
  BackupFileVerificationResponse,
} from '../types/backup-job'
import { mapBackupJobResponse, mapBackupFileVerificationResponse } from '../types/backup-job'
import type { ActionResult, VoidResult } from '@/lib/api-types'
import { toServiceError } from '@/lib/service-error'

export type TriggerBackupResult = ActionResult<BackupJob>

export interface TriggerBackupOptions {
  signal?: AbortSignal
  timeout?: number
}

export async function listBackupJobs(appId: number, signal?: AbortSignal): Promise<BackupJob[]> {
  const res = await fetch(`/api/backup-jobs?app_id=${appId}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch backup history')
  const data = (await res.json()) as BackupJobResponse[]
  return data.map(mapBackupJobResponse)
}

export async function fetchBackupJob(jobId: string, signal?: AbortSignal): Promise<BackupJob> {
  const res = await fetch(`/api/backup-jobs/${jobId}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch backup job')
  const data = (await res.json()) as BackupJobResponse
  return mapBackupJobResponse(data)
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
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      return { success: false, error: 'Request timed out' }
    }
    return toServiceError(err)
  }
}

export async function cancelBackupJob(appId: number, jobId: string): Promise<VoidResult> {
  try {
    const response = await fetch(`/api/backup-jobs/${jobId}/cancel?app_id=${appId}`, {
      method: 'POST',
    })

    if (!response.ok) {
      let errorMessage = 'Something went wrong'
      try {
        const errData = await response.json()
        errorMessage = errData.message || errorMessage
      } catch {
        errorMessage = `Request failed with status ${response.status}`
      }

      return { success: false, error: errorMessage }
    }

    return { success: true }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}

export interface VerifyBackupFileResult {
  success: boolean
  verification?: BackupFileVerification
  error?: string
}

export async function verifyBackupFile(jobId: string): Promise<VerifyBackupFileResult> {
  try {
    const res = await fetch(`/api/backup-jobs/${jobId}/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    })
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}))
      return { success: false, error: errorData.message || 'Failed to verify backup file' }
    }
    const data = (await res.json()) as BackupFileVerificationResponse
    return { success: true, verification: mapBackupFileVerificationResponse(data) }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error)
    return { success: false, error: msg || 'Failed to verify backup file' }
  }
}

export async function listBackupVerifications(jobId: string): Promise<BackupFileVerification[]> {
  const res = await fetch(`/api/backup-jobs/${jobId}/verifications`)
  if (!res.ok) throw new Error('Failed to fetch backup verification history')
  const data = (await res.json()) as BackupFileVerificationResponse[]
  return data.map(mapBackupFileVerificationResponse)
}
