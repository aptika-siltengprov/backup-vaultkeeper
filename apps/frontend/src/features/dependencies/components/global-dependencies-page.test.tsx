import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GlobalDependenciesOverview } from '../types/dependency-types'

const fetchOverviewMock = vi.fn()
const triggerScanMock = vi.fn()
const listGitCredentialsMock = vi.fn()
const toastSuccessMock = vi.fn()
const toastErrorMock = vi.fn()
const usePageHeaderMock = vi.fn()

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccessMock(...args),
    error: (...args: unknown[]) => toastErrorMock(...args),
  },
}))

vi.mock('../api/dependencies-api', () => ({
  fetchGlobalDependenciesOverview: (...args: unknown[]) => fetchOverviewMock(...args),
  triggerDependencyScan: (...args: unknown[]) => triggerScanMock(...args),
}))

vi.mock('../api/git-credentials-api', () => ({
  fetchGitCredentials: (...args: unknown[]) => listGitCredentialsMock(...args),
  createGitCredential: vi.fn(),
  updateGitCredential: vi.fn(),
  deleteGitCredential: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    search,
    children,
    className,
  }: {
    to: string
    params?: Record<string, string>
    search?: Record<string, string>
    children: React.ReactNode
    className?: string
  }) => {
    let href = to
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        href = href.replace(`$${k}`, v)
      }
    }
    if (search) {
      const qs = new URLSearchParams(search).toString()
      if (qs) href = `${href}?${qs}`
    }
    return (
      <a href={href} className={className}>
        {children}
      </a>
    )
  },
}))

vi.mock('@/hooks/use-page-header', () => ({
  usePageHeader: (...args: unknown[]) => usePageHeaderMock(...args),
}))

import { GlobalDependenciesPage } from './global-dependencies-page'

const sampleOverview: GlobalDependenciesOverview = {
  targets: [
    {
      id: 10,
      projectId: 1,
      projectName: 'Alpha',
      projectKey: 'ALP',
      name: 'Web App',
      sourceType: 'git',
      ecosystem: 'node',
      repoUrl: 'https://github.com/org/web.git',
      branch: 'main',
      gitCredentialId: null,
      localPath: null,
      subpath: null,
      schedule: 'daily',
      lastScanAt: '2026-12-20T10:00:00.000Z',
      lastScanStatus: 'success',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
      latestScan: null,
      latestSuccessScan: null,
      outdatedMajor: 1,
      outdatedMinor: 2,
      outdatedPatch: 3,
      vulnCritical: 1,
      vulnHigh: 2,
      vulnMedium: 0,
      vulnLow: 0,
      vulnUnknown: 0,
    },
    {
      id: 11,
      projectId: 2,
      projectName: 'Beta',
      projectKey: 'BET',
      name: 'API Service',
      sourceType: 'local',
      ecosystem: 'go',
      repoUrl: null,
      branch: null,
      gitCredentialId: null,
      localPath: '/srv/beta',
      subpath: null,
      schedule: 'weekly',
      lastScanAt: '2026-12-19T10:00:00.000Z',
      lastScanStatus: 'success',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-19T10:00:00.000Z',
      latestScan: null,
      latestSuccessScan: null,
      outdatedMajor: 0,
      outdatedMinor: 0,
      outdatedPatch: 1,
      vulnCritical: 0,
      vulnHigh: 0,
      vulnMedium: 0,
      vulnLow: 0,
      vulnUnknown: 0,
    },
  ],
  totals: {
    targetCount: 2,
    projectCount: 2,
    outdatedMajor: 1,
    outdatedMinor: 2,
    outdatedPatch: 4,
    vulnCritical: 1,
    vulnHigh: 2,
    vulnMedium: 0,
    vulnLow: 0,
    vulnUnknown: 0,
  },
  projects: [
    { id: 1, name: 'Alpha', key: 'ALP' },
    { id: 2, name: 'Beta', key: 'BET' },
  ],
}

describe('GlobalDependenciesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchOverviewMock.mockResolvedValue(sampleOverview)
    listGitCredentialsMock.mockResolvedValue([])
    triggerScanMock.mockResolvedValue({ success: true, data: { id: 99, status: 'success' } })
  })

  it('renders aggregate counters, targets, and project Dependencies tab links', async () => {
    render(<GlobalDependenciesPage />)

    expect(await screen.findByText('Web App')).toBeInTheDocument()
    expect(screen.getByText('API Service')).toBeInTheDocument()

    expect(screen.getByTestId('total-targets')).toHaveTextContent('2')
    expect(screen.getByTestId('total-vulns')).toHaveTextContent('3')
    expect(screen.getByTestId('total-outdated')).toHaveTextContent('7')

    const alphaLink = screen.getByRole('link', { name: /alpha/i })
    expect(alphaLink).toHaveAttribute('href', '/projects/1?tab=dependencies')
    const betaLink = screen.getByRole('link', { name: /beta/i })
    expect(betaLink).toHaveAttribute('href', '/projects/2?tab=dependencies')
  })

  it('filters by ecosystem, project, severity, and search query', async () => {
    render(<GlobalDependenciesPage />)
    await screen.findByText('Web App')

    fireEvent.click(screen.getByRole('combobox', { name: /ecosystem/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'Go' }))
    await waitFor(() => {
      expect(fetchOverviewMock).toHaveBeenCalledWith(
        expect.objectContaining({ ecosystem: 'go' }),
        expect.any(AbortSignal),
      )
    })

    fireEvent.click(screen.getByRole('combobox', { name: /project/i }))
    fireEvent.click(await screen.findByRole('option', { name: /beta \(bet\)/i }))
    await waitFor(() => {
      expect(fetchOverviewMock).toHaveBeenCalledWith(
        expect.objectContaining({ projectId: 2 }),
        expect.any(AbortSignal),
      )
    })

    fireEvent.click(screen.getByRole('combobox', { name: /vulnerabilities/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'Critical' }))
    await waitFor(() => {
      expect(fetchOverviewMock).toHaveBeenCalledWith(
        expect.objectContaining({ severity: 'critical' }),
        expect.any(AbortSignal),
      )
    })

    fireEvent.click(screen.getByRole('combobox', { name: /search/i }))
    fireEvent.change(await screen.findByPlaceholderText(/search targets/i), {
      target: { value: 'api' },
    })
    await waitFor(() => {
      expect(fetchOverviewMock).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'api' }),
        expect.any(AbortSignal),
      )
    })
  })

  it('triggers a manual scan from a target row and refreshes overview', async () => {
    render(<GlobalDependenciesPage />)
    await screen.findByText('Web App')

    const callsBefore = fetchOverviewMock.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: /scan web app/i }))

    await waitFor(() => {
      expect(triggerScanMock).toHaveBeenCalledWith(10)
    })
    await waitFor(() => {
      expect(fetchOverviewMock.mock.calls.length).toBeGreaterThan(callsBefore)
    })
  })

  it('shows an error toast when a manual scan returns failed status', async () => {
    triggerScanMock.mockResolvedValue({
      success: true,
      data: { id: 100, status: 'failed', errorMessage: 'Registry unreachable' },
    })

    render(<GlobalDependenciesPage />)
    await screen.findByText('Web App')

    const callsBefore = fetchOverviewMock.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: /scan web app/i }))

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith('Registry unreachable')
    })
    expect(toastSuccessMock).not.toHaveBeenCalled()
    await waitFor(() => {
      expect(fetchOverviewMock.mock.calls.length).toBeGreaterThan(callsBefore)
    })
  })

  it('registers Git Credentials action in page header and opens dialog', async () => {
    render(<GlobalDependenciesPage />)
    await screen.findByText('Web App')

    const headerCall = usePageHeaderMock.mock.calls.at(-1)?.[0] as {
      action?: { label: string; onClick?: () => void }
    }
    expect(headerCall.action?.label).toBe('Git Credentials')
    headerCall.action?.onClick?.()
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('shows empty state when no targets match filters', async () => {
    fetchOverviewMock.mockResolvedValue({
      targets: [],
      totals: {
        targetCount: 0,
        projectCount: 0,
        outdatedMajor: 0,
        outdatedMinor: 0,
        outdatedPatch: 0,
        vulnCritical: 0,
        vulnHigh: 0,
        vulnMedium: 0,
        vulnLow: 0,
        vulnUnknown: 0,
      },
      projects: [],
    })

    render(<GlobalDependenciesPage />)
    expect(await screen.findByText(/no dependency targets found/i)).toBeInTheDocument()
  })
})
