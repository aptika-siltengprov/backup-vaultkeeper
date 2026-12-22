import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GlobalDependenciesOverview } from '../types/dependency-types'

const fetchOverviewMock = vi.fn()
const fetchSnapshotMock = vi.fn()
const triggerScanMock = vi.fn()
const listGitCredentialsMock = vi.fn()
const toastSuccessMock = vi.fn()
const toastErrorMock = vi.fn()
const usePageHeaderMock = vi.fn()
const routerInvalidateMock = vi.fn()

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccessMock(...args),
    error: (...args: unknown[]) => toastErrorMock(...args),
  },
}))

vi.mock('../api/dependencies-api', () => ({
  fetchGlobalDependenciesOverview: (...args: unknown[]) => fetchOverviewMock(...args),
  fetchDependencySnapshot: (...args: unknown[]) => fetchSnapshotMock(...args),
  triggerDependencyScan: (...args: unknown[]) => triggerScanMock(...args),
}))

vi.mock('../api/git-credentials-api', () => ({
  fetchGitCredentials: (...args: unknown[]) => listGitCredentialsMock(...args),
  createGitCredential: vi.fn(),
  updateGitCredential: vi.fn(),
  deleteGitCredential: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ invalidate: routerInvalidateMock }),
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
    fetchSnapshotMock.mockReset()
    listGitCredentialsMock.mockResolvedValue([])
    triggerScanMock.mockResolvedValue({ success: true, data: { id: 99, status: 'success' } })
  })

  afterEach(() => {
    vi.useRealTimers()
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

  it('does not show premature toast on 202 running response and polls every 2s until success', async () => {
    vi.useFakeTimers()
    triggerScanMock.mockResolvedValue({ success: true, data: { id: 201, status: 'running' } })
    fetchSnapshotMock
      .mockResolvedValueOnce({
        target: sampleOverview.targets[0],
        latestScan: { id: 201, status: 'running', errorMessage: null },
        latestSuccessScan: null,
        packages: [],
        vulnerabilities: [],
        scans: [],
      })
      .mockResolvedValueOnce({
        target: sampleOverview.targets[0],
        latestScan: { id: 201, status: 'success', errorMessage: null },
        latestSuccessScan: { id: 201, status: 'success', errorMessage: null },
        packages: [],
        vulnerabilities: [],
        scans: [],
      })

    render(<GlobalDependenciesPage />)
    await act(async () => {
      for (let i = 0; i < 6; i += 1) await Promise.resolve()
    })

    const scanWebBtn = screen.getByRole('button', { name: /scan web app/i })
    const callsBefore = fetchOverviewMock.mock.calls.length

    fireEvent.click(scanWebBtn)
    await act(async () => {
      for (let i = 0; i < 6; i += 1) await Promise.resolve()
    })

    expect(triggerScanMock).toHaveBeenCalledWith(10)
    expect(toastSuccessMock).not.toHaveBeenCalled()
    expect(toastErrorMock).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /scan web app/i })).toBeDisabled()
    expect(fetchSnapshotMock).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(fetchSnapshotMock).toHaveBeenCalledTimes(1)
    expect(fetchSnapshotMock).toHaveBeenLastCalledWith(10, expect.any(AbortSignal))
    expect(toastSuccessMock).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /scan web app/i })).toBeDisabled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(fetchSnapshotMock).toHaveBeenCalledTimes(2)
    expect(toastSuccessMock).toHaveBeenCalledWith('Scanned Web App')
    expect(routerInvalidateMock).toHaveBeenCalledTimes(1)
    expect(fetchOverviewMock.mock.calls.length).toBeGreaterThan(callsBefore)
    expect(screen.getByRole('button', { name: /scan web app/i })).not.toBeDisabled()
  })

  it('shows failure toast and refreshes when polled scan finishes with failed status', async () => {
    vi.useFakeTimers()
    triggerScanMock.mockResolvedValue({ success: true, data: { id: 202, status: 'running' } })
    fetchSnapshotMock.mockResolvedValueOnce({
      target: sampleOverview.targets[0],
      latestScan: { id: 202, status: 'failed', errorMessage: 'OSV timeout' },
      latestSuccessScan: null,
      packages: [],
      vulnerabilities: [],
      scans: [],
    })

    render(<GlobalDependenciesPage />)
    await act(async () => {
      await Promise.resolve()
    })

    const scanWebBtn = screen.getByRole('button', { name: /scan web app/i })
    const callsBefore = fetchOverviewMock.mock.calls.length

    await act(async () => {
      fireEvent.click(scanWebBtn)
      await Promise.resolve()
    })

    expect(toastErrorMock).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })

    expect(toastErrorMock).toHaveBeenCalledWith('OSV timeout')
    expect(toastSuccessMock).not.toHaveBeenCalled()
    expect(routerInvalidateMock).toHaveBeenCalledTimes(1)
    expect(fetchOverviewMock.mock.calls.length).toBeGreaterThan(callsBefore)
    expect(scanWebBtn).not.toBeDisabled()
  })

  it('tracks independent concurrent scanning states per target', async () => {
    vi.useFakeTimers()
    triggerScanMock.mockImplementation((targetId: number) =>
      Promise.resolve({ success: true, data: { id: 300 + targetId, status: 'running' } }),
    )
    fetchSnapshotMock.mockImplementation((targetId: number) =>
      Promise.resolve({
        target: targetId === 10 ? sampleOverview.targets[0] : sampleOverview.targets[1],
        latestScan: {
          id: 300 + targetId,
          status: targetId === 10 ? 'success' : 'running',
          errorMessage: null,
        },
        latestSuccessScan: null,
        packages: [],
        vulnerabilities: [],
        scans: [],
      }),
    )

    render(<GlobalDependenciesPage />)
    await act(async () => {
      await Promise.resolve()
    })

    fireEvent.click(screen.getByRole('button', { name: /scan web app/i }))
    fireEvent.click(screen.getByRole('button', { name: /scan api service/i }))
    await act(async () => {
      for (let i = 0; i < 6; i += 1) await Promise.resolve()
    })

    expect(screen.getByRole('button', { name: /scan web app/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /scan api service/i })).toBeDisabled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })

    expect(toastSuccessMock).toHaveBeenCalledWith('Scanned Web App')
    expect(toastSuccessMock).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /scan web app/i })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: /scan api service/i })).toBeDisabled()
  })

  it('stops polling and aborts pending requests on unmount', async () => {
    vi.useFakeTimers()
    triggerScanMock.mockResolvedValue({ success: true, data: { id: 203, status: 'running' } })
    let capturedSignal: AbortSignal | undefined
    fetchSnapshotMock.mockImplementation((_targetId: number, signal?: AbortSignal) => {
      capturedSignal = signal
      return new Promise(() => {})
    })

    const { unmount } = render(<GlobalDependenciesPage />)
    await act(async () => {
      await Promise.resolve()
    })

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /scan web app/i }))
      await Promise.resolve()
    })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(fetchSnapshotMock).toHaveBeenCalledTimes(1)
    expect(capturedSignal?.aborted).toBe(false)

    unmount()
    expect(capturedSignal?.aborted).toBe(true)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000)
    })
    expect(fetchSnapshotMock).toHaveBeenCalledTimes(1)
  })

  it('starts polling targets that are already running on initial load', async () => {
    vi.useFakeTimers()
    fetchOverviewMock.mockResolvedValue({
      ...sampleOverview,
      targets: [
        { ...sampleOverview.targets[0], lastScanStatus: 'running' },
        sampleOverview.targets[1],
      ],
    })
    fetchSnapshotMock.mockResolvedValueOnce({
      target: sampleOverview.targets[0],
      latestScan: { id: 400, status: 'success', errorMessage: null },
      latestSuccessScan: { id: 400, status: 'success', errorMessage: null },
      packages: [],
      vulnerabilities: [],
      scans: [],
    })

    render(<GlobalDependenciesPage />)
    await act(async () => {
      for (let i = 0; i < 6; i += 1) await Promise.resolve()
    })

    expect(screen.getByRole('button', { name: /scan web app/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /scan api service/i })).not.toBeDisabled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })

    expect(fetchSnapshotMock).toHaveBeenCalledTimes(1)
    expect(fetchSnapshotMock).toHaveBeenCalledWith(10, expect.any(AbortSignal))
    expect(toastSuccessMock).toHaveBeenCalledWith('Scanned Web App')
    expect(routerInvalidateMock).toHaveBeenCalledTimes(1)
  })
})
