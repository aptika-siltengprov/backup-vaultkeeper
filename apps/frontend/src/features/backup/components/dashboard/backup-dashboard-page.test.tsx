import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { BackupDashboardPage } from './backup-dashboard-page'
import type { DashboardStats } from '../../types'

vi.mock('@tanstack/react-router', () => ({
  Await: ({
    promise,
    children,
  }: {
    promise: Promise<unknown>
    children: (data: unknown) => React.ReactNode
  }) => {
    const [data, setData] = React.useState<unknown>(null)
    React.useEffect(() => {
      promise.then(setData)
    }, [promise])
    return data ? <>{children(data)}</> : null
  },
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useRouter: () => ({ invalidate: vi.fn() }),
  useNavigate: () => vi.fn(),
}))

vi.mock('@/hooks/use-page-header', () => ({
  usePageHeader: vi.fn(),
}))

import * as React from 'react'

function makeStats(overrides: Partial<DashboardStats> = {}): DashboardStats {
  return {
    appsCount: 1,
    storageTargetsCount: 1,
    recentJobs: [],
    jobsByStatus: { success: 1, failed: 0, rejected: 0, in_progress: 0 },
    activeJobsCount: 0,
    overdueProjects: [],
    verificationFailedProjects: [],
    ...overrides,
  }
}

describe('BackupDashboardPage', () => {
  it('renders verification-failed banner alongside overdue banner when both are non-empty', async () => {
    const stats = makeStats({
      overdueProjects: [{ id: 1, name: 'Alpha', key: 'ALP', overdue: true, overdue_since: null }],
      verificationFailedProjects: [
        {
          id: 2,
          name: 'Beta',
          key: 'BET',
          backupJobId: 'job-2',
          verifiedAt: '2026-01-01T10:00:00.000Z',
          errorMessage: 'File missing',
        },
      ],
    })

    render(
      <BackupDashboardPage
        statsPromise={Promise.resolve(stats)}
        appsPromise={Promise.resolve([])}
        storageTargetsPromise={Promise.resolve([])}
      />,
    )

    expect(await screen.findByText(/Overdue Backup:/i)).toBeInTheDocument()
    expect(screen.getByText(/Verification Failed:/i)).toBeInTheDocument()
    expect(screen.getByText(/Beta \(BET\)/)).toBeInTheDocument()
  })

  it('hides verification-failed banner when verificationFailedProjects is empty', async () => {
    const stats = makeStats({ verificationFailedProjects: [] })

    render(
      <BackupDashboardPage
        statsPromise={Promise.resolve(stats)}
        appsPromise={Promise.resolve([])}
        storageTargetsPromise={Promise.resolve([])}
      />,
    )

    await screen.findByText(/Active configured projects/i)
    expect(screen.queryByText(/Verification Failed:/i)).not.toBeInTheDocument()
  })
})
