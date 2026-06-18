import type { StorageTarget, StorageTargetResponse } from '@/types'
import { mapStorageTargetResponse } from '@/types'

export async function fetchStorageTargets(signal?: AbortSignal): Promise<StorageTarget[]> {
  const res = await fetch('/api/storage-targets', { signal })
  if (!res.ok) throw new Error('Failed to fetch storage targets')
  const data = (await res.json()) as StorageTargetResponse[]
  return data.map(mapStorageTargetResponse)
}
