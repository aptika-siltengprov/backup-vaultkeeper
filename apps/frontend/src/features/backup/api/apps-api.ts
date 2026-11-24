import type { App, AppResponse } from '../types/app'
import { mapAppResponse } from '../types/app'

export async function fetchApps(signal?: AbortSignal): Promise<App[]> {
  const res = await fetch('/api/projects', { signal })
  if (!res.ok) throw new Error('Failed to fetch apps')
  const data = (await res.json()) as AppResponse[]
  return data.map(mapAppResponse)
}
