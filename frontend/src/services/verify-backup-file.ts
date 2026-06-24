import type { BackupFileVerification, BackupFileVerificationResponse } from '@/types'
import { mapBackupFileVerificationResponse } from '@/types'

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
