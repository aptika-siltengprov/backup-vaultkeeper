import type { DashboardStats, DashboardStatsResponse } from '@/types'
import { mapDashboardStatsResponse } from '@/types'

export async function fetchDashboardStats(signal?: AbortSignal): Promise<DashboardStats> {
  const res = await fetch('/api/dashboard', { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch dashboard stats')
  }
  const data = (await res.json()) as DashboardStatsResponse
  return mapDashboardStatsResponse(data)
}
