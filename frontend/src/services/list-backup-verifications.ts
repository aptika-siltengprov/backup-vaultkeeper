import type { BackupFileVerification, BackupFileVerificationResponse } from '@/types'
import { mapBackupFileVerificationResponse } from '@/types'

export async function listBackupVerifications(jobId: string): Promise<BackupFileVerification[]> {
  const res = await fetch(`/api/backup-jobs/${jobId}/verifications`)
  if (!res.ok) throw new Error('Failed to fetch backup verification history')
  const data = (await res.json()) as BackupFileVerificationResponse[]
  return data.map(mapBackupFileVerificationResponse)
}
