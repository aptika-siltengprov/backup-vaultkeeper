import type { BackupJob, BackupJobResponse } from '@/types'
import { mapBackupJobResponse } from '@/types'

export async function listBackupJobs(appId: number, signal?: AbortSignal): Promise<BackupJob[]> {
  const res = await fetch(`/api/backup-jobs?app_id=${appId}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch backup history')
  const data = (await res.json()) as BackupJobResponse[]
  return data.map(mapBackupJobResponse)
}
