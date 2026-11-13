import type { DashboardStats, DashboardStatsResponse } from '../types/backup-dashboard'
import { mapDashboardStatsResponse } from '../types/backup-dashboard'

export async function fetchDashboardStats(signal?: AbortSignal): Promise<DashboardStats> {
  const res = await fetch('/api/dashboard', { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch dashboard stats')
  }
  const data = (await res.json()) as DashboardStatsResponse
  return mapDashboardStatsResponse(data)
}
