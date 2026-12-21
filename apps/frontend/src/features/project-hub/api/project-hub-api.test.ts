import { beforeEach, describe, expect, it, vi } from 'vitest'

const { apiFetchMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
}))

vi.mock('@/lib/http-client', () => ({
  apiFetch: apiFetchMock,
}))

import { fetchProjectHubSummaries, pinProject, unpinProject } from './project-hub-api'

describe('project-hub-api', () => {
  beforeEach(() => {
    apiFetchMock.mockReset()
  })

  it('fetches project hub summaries from /project-hub/summaries', async () => {
    const mockProjects = [
      {
        id: 1,
        name: 'Alpha',
        key: 'ALP',
        description: null,
        logoUrl: null,
        tags: ['core'],
        updatedAt: '2026-11-17T00:00:00.000Z',
        pinned: true,
        pinnedAt: '2026-11-17T00:00:00.000Z',
        tasks: { activeCount: 2, overdueCount: 0, inProgressCount: 1, nextMilestone: null },
        backup: {
          configured: false,
          lastJobStatus: null,
          lastJobAt: null,
          nextScheduleRun: null,
          defaultStorageTargetName: null,
        },
        uptime: {
          configured: false,
          health: 'unknown',
          monitorsUp: 0,
          monitorsTotal: 0,
          openIncidents: 0,
        },
        dependencies: {
          configured: false,
          target_count: 0,
          outdated_major: 0,
          outdated_minor: 0,
          outdated_patch: 0,
          vuln_critical: 0,
          vuln_high: 0,
          vuln_medium: 0,
          vuln_low: 0,
          vuln_unknown: 0,
          last_scan_status: null,
          last_scan_at: null,
        },
      },
    ]
    apiFetchMock.mockResolvedValue({ projects: mockProjects })

    const controller = new AbortController()
    const result = await fetchProjectHubSummaries(controller.signal)

    expect(apiFetchMock).toHaveBeenCalledWith('/api/project-hub/summaries', {
      signal: controller.signal,
    })
    expect(result).toEqual([
      {
        ...mockProjects[0],
        dependencies: {
          configured: false,
          targetCount: 0,
          outdatedMajor: 0,
          outdatedMinor: 0,
          outdatedPatch: 0,
          vulnCritical: 0,
          vulnHigh: 0,
          vulnMedium: 0,
          vulnLow: 0,
          vulnUnknown: 0,
          lastScanStatus: null,
          lastScanAt: null,
        },
      },
    ])
  })

  it('pins a project via PUT /project-hub/pins/:projectId', async () => {
    apiFetchMock.mockResolvedValue({ ok: true })

    await pinProject(42)

    expect(apiFetchMock).toHaveBeenCalledWith('/api/project-hub/pins/42', {
      method: 'PUT',
    })
  })

  it('unpins a project via DELETE /project-hub/pins/:projectId', async () => {
    apiFetchMock.mockResolvedValue({ ok: true })

    await unpinProject(42)

    expect(apiFetchMock).toHaveBeenCalledWith('/api/project-hub/pins/42', {
      method: 'DELETE',
    })
  })
})
