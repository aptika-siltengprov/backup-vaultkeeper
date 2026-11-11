import type { App, AppResponse } from '@/types'
import { mapAppResponse } from '@/types'

export async function fetchApps(signal?: AbortSignal): Promise<App[]> {
  const res = await fetch('/api/apps', { signal })
  if (!res.ok) throw new Error('Failed to fetch apps')
  const data = (await res.json()) as AppResponse[]
  return data.map(mapAppResponse)
}

export async function fetchApp(id: number, signal?: AbortSignal): Promise<App> {
  const res = await fetch(`/api/apps/${id}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch app')
  const data = (await res.json()) as AppResponse
  return mapAppResponse(data)
}
