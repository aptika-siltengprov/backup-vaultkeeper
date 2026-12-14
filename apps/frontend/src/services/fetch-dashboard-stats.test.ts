import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchDashboardStats } from './fetch-dashboard-stats'

describe('fetchDashboardStats', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('sends GET to /api/dashboard and returns mapped DashboardStats', async () => {
    const mockResponse = {
      apps_count: 5,
      storage_targets_count: 3,
      recent_jobs: [
        {
          id: 'bk_1',
          app_id: 10,
          storage_target_id: 20,
          triggered_by: 'manual',
          status: 'success',
          triggered_at: '2026-06-21T10:00:00.000Z',
          started_at: '2026-06-21T10:01:00.000Z',
          completed_at: '2026-06-21T10:05:00.000Z',
          bytes_uploaded: 1024,
          duration_seconds: 240,
          error_message: null,
          failure_reason: null,
          file_name: null,
          file_path: null,
          callback_url: null,
          created_at: '2026-06-21T10:00:00.000Z',
          updated_at: '2026-06-21T10:05:00.000Z',
          app_name: 'App One',
          storage_target_name: 'Target A',
        },
      ],
      jobs_by_status: {
        success: 10,
        failed: 2,
        rejected: 0,
        in_progress: 1,
      },
      active_jobs_count: 1,
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    } as Response)

    const stats = await fetchDashboardStats()

    expect(globalThis.fetch).toHaveBeenCalledWith('/api/dashboard', expect.any(Object))
    expect(stats).toEqual({
      appsCount: 5,
      storageTargetsCount: 3,
      recentJobs: [
        {
          id: 'bk_1',
          appId: 10,
          storageTargetId: 20,
          storageTargetName: 'Target A',
          appName: 'App One',
          triggeredBy: 'manual',
          status: 'success',
          triggeredAt: '2026-06-21T10:00:00.000Z',
          startedAt: '2026-06-21T10:01:00.000Z',
          completedAt: '2026-06-21T10:05:00.000Z',
          bytesUploaded: 1024,
          durationSeconds: 240,
          errorMessage: null,
          failureReason: null,
          fileName: null,
          filePath: null,
          callbackUrl: null,
          createdAt: '2026-06-21T10:00:00.000Z',
          updatedAt: '2026-06-21T10:05:00.000Z',
        },
      ],
      jobsByStatus: {
        success: 10,
        failed: 2,
        rejected: 0,
        in_progress: 1,
      },
      activeJobsCount: 1,
      overdueProjects: [],
      verificationFailedProjects: [],
    })
  })

  it('throws error when fetch fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
    } as Response)

    await expect(fetchDashboardStats()).rejects.toThrow('Failed to fetch dashboard stats')
  })
})
