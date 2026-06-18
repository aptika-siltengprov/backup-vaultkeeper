import type { StorageTarget, StorageTargetResponse } from '@/types'
import { mapStorageTargetResponse } from '@/types'

export async function fetchStorageTarget(id: number, signal?: AbortSignal): Promise<StorageTarget> {
  const res = await fetch(`/api/storage-targets/${id}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch storage target')
  const data = (await res.json()) as StorageTargetResponse
  return mapStorageTargetResponse(data)
}
