import type {
  AppKeyMetadata,
  AppKeyMetadataResponse,
  GlobalAppKey,
  GlobalAppKeyResponse,
} from '@/types'
import { mapAppKeyResponse, mapGlobalAppKeyResponse } from '@/types'

export async function fetchAppKeys(appId: number, signal?: AbortSignal): Promise<AppKeyMetadata[]> {
  const res = await fetch(`/api/projects/${appId}/backup-keys`, { signal })
  if (!res.ok) throw new Error('Failed to fetch keys')
  const data = (await res.json()) as AppKeyMetadataResponse[]
  return data.map(mapAppKeyResponse)
}

export async function fetchGlobalKeys(signal?: AbortSignal): Promise<GlobalAppKey[]> {
  const res = await fetch('/api/backup-keys', { signal })
  if (!res.ok) throw new Error('Failed to fetch app keys')
  const data = (await res.json()) as GlobalAppKeyResponse[]
  return data.map(mapGlobalAppKeyResponse)
}
