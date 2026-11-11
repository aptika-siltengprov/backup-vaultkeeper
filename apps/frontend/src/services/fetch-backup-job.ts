import type { BackupJob, BackupJobResponse } from '@/types'
import { mapBackupJobResponse } from '@/types'

export async function fetchBackupJob(jobId: string): Promise<BackupJob> {
  const res = await fetch(`/api/backup-jobs/${jobId}`)
  if (!res.ok) throw new Error('Failed to fetch backup job')
  const data = (await res.json()) as BackupJobResponse
  return mapBackupJobResponse(data)
}
