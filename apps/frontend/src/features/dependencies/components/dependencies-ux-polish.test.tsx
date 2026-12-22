import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  DependencySnapshot,
  DependencyTarget,
  GlobalDependenciesOverview,
} from '../types/dependency-types'

const fetchOverviewMock = vi.fn()
const fetchTargetsMock = vi.fn()
const fetchSnapshotMock = vi.fn()
const updateTargetMock = vi.fn()
const triggerScanMock = vi.fn()
const listGitCredentialsMock = vi.fn()
const routerInvalidateMock = vi.fn()
const usePageHeaderMock = vi.fn()

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

vi.mock('../api/dependencies-api', () => ({
  fetchGlobalDependenciesOverview: (...args: unknown[]) => fetchOverviewMock(...args),
  fetchDependencyTargets: (...args: unknown[]) => fetchTargetsMock(...args),
  fetchDependencySnapshot: (...args: unknown[]) => fetchSnapshotMock(...args),
  createDependencyTarget: vi.fn(),
  updateDependencyTarget: (...args: unknown[]) => updateTargetMock(...args),
  deleteDependencyTarget: vi.fn(),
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
    search?: Record<string, string | number | undefined>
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
      const qs = new URLSearchParams()
      for (const [k, v] of Object.entries(search)) {
        if (v !== undefined) qs.set(k, String(v))
      }
      const str = qs.toString()
      if (str) href = `${href}?${str}`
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

import { DependencyTargetSourceFields } from './dependency-target-source-fields'
import { DependencyVulnerabilitiesList } from './dependency-vulnerabilities-list'
import { GlobalDependenciesPage } from './global-dependencies-page'
import { ProjectDependenciesTab } from './project-dependencies-tab'

const sampleOverview: GlobalDependenciesOverview = {
  targets: [
    {
      id: 42,
      projectId: 7,
      projectName: 'Atlas',
      projectKey: 'ATL',
      name: 'Web Frontend',
      sourceType: 'git',
      ecosystem: 'node',
      repoUrl: 'https://github.com/org/atlas-web.git',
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
      outdatedMinor: 0,
      outdatedPatch: 0,
      vulnCritical: 0,
      vulnHigh: 1,
      vulnMedium: 0,
      vulnLow: 0,
      vulnUnknown: 0,
    },
  ],
  totals: {
    targetCount: 1,
    projectCount: 1,
    outdatedMajor: 1,
    outdatedMinor: 0,
    outdatedPatch: 0,
    vulnCritical: 0,
    vulnHigh: 1,
    vulnMedium: 0,
    vulnLow: 0,
    vulnUnknown: 0,
  },
  projects: [{ id: 7, name: 'Atlas', key: 'ATL' }],
}

const sampleTarget: DependencyTarget = {
  id: 10,
  projectId: 7,
  name: 'Core API',
  sourceType: 'git',
  ecosystem: 'node',
  repoUrl: 'https://github.com/org/core-api.git',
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
}

const sampleSnapshot: DependencySnapshot = {
  target: sampleTarget,
  latestScan: null,
  latestSuccessScan: null,
  packages: [
    {
      id: 1,
      targetId: 10,
      name: 'shared-pkg',
      currentVersion: '1.0.0',
      latestVersion: '1.1.0',
      updateType: 'minor',
      isDirect: true,
      isDev: false,
      ecosystem: 'node',
    },
    {
      id: 2,
      targetId: 10,
      name: 'shared-pkg',
      currentVersion: '2.0.0',
      latestVersion: '2.1.0',
      updateType: 'minor',
      isDirect: false,
      isDev: true,
      ecosystem: 'node',
    },
  ],
  vulnerabilities: [
    {
      id: 100,
      targetId: 10,
      packageName: 'shared-pkg',
      installedVersion: '1.0.0',
      advisoryId: 'GHSA-1111-1111-1111',
      aliases: [],
      severity: 'high',
      fixedVersion: '1.0.1',
      summary: 'Runtime advisory',
      referenceUrl: 'https://osv.dev/vulnerability/GHSA-1111-1111-1111',
    },
    {
      id: 101,
      targetId: 10,
      packageName: 'shared-pkg',
      installedVersion: '2.0.0',
      advisoryId: 'GHSA-2222-2222-2222',
      aliases: [],
      severity: 'medium',
      fixedVersion: '2.0.1',
      summary: 'Dev advisory',
      referenceUrl: 'https://osv.dev/vulnerability/GHSA-2222-2222-2222',
    },
  ],
  scans: [],
}

describe('Dependencies UX polish (#7)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchOverviewMock.mockResolvedValue(sampleOverview)
    fetchTargetsMock.mockResolvedValue([sampleTarget])
    fetchSnapshotMock.mockResolvedValue(sampleSnapshot)
    listGitCredentialsMock.mockResolvedValue([])
    routerInvalidateMock.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('deep-links clicked target in global dependencies table to ?tab=dependencies&targetId=<id>', async () => {
    render(<GlobalDependenciesPage />)

    const targetLink = await screen.findByRole('link', { name: /web frontend/i })
    expect(targetLink).toHaveAttribute('href', '/projects/7?tab=dependencies&targetId=42')
  })

  it('avoids double-fetching initialOverviewPromise under React StrictMode', async () => {
    const initialPromise = Promise.resolve(sampleOverview)

    render(
      <StrictMode>
        <GlobalDependenciesPage initialOverviewPromise={initialPromise} />
      </StrictMode>,
    )

    await screen.findByText('Web Frontend')
    expect(fetchOverviewMock).not.toHaveBeenCalled()
  })

  it('debounces global dependencies search by 250ms and passes AbortSignal', async () => {
    vi.useFakeTimers()

    render(<GlobalDependenciesPage initialOverviewPromise={Promise.resolve(sampleOverview)} />)

    await act(async () => {
      await Promise.resolve()
    })
    fetchOverviewMock.mockClear()

    fireEvent.click(screen.getByRole('combobox', { name: /search/i }))
    const input = screen.getByPlaceholderText(/search targets/i)
    fireEvent.change(input, { target: { value: 'a' } })
    fireEvent.change(input, { target: { value: 'at' } })
    fireEvent.change(input, { target: { value: 'atlas' } })

    // Before 250ms elapses, no fetch should fire
    expect(fetchOverviewMock).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(250)
      await Promise.resolve()
    })

    expect(fetchOverviewMock).toHaveBeenCalledTimes(1)
    expect(fetchOverviewMock).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'atlas' }),
      expect.any(AbortSignal),
    )
  })

  it('keys vulnerability scope badges and filtering on name@version', async () => {
    render(
      <DependencyVulnerabilitiesList
        vulnerabilities={sampleSnapshot.vulnerabilities}
        packages={sampleSnapshot.packages}
      />,
    )

    const runtimeCard = screen.getByText('GHSA-1111-1111-1111').closest('div.space-y-2')
    const devCard = screen.getByText('GHSA-2222-2222-2222').closest('div.space-y-2')

    expect(runtimeCard).toHaveTextContent('runtime')
    expect(devCard).toHaveTextContent('dev')
  })

  it('labels the Git ref input as "Branch or tag (optional)"', () => {
    render(
      <DependencyTargetSourceFields
        sourceType="git"
        repoUrl="https://github.com/org/repo.git"
        branch=""
        gitCredentialId=""
        localPath=""
        subpath=""
        credentials={[]}
        errors={{
          repoUrl: [],
          branch: [],
          gitCredentialId: [],
          localPath: [],
          subpath: [],
        }}
        onChange={vi.fn()}
        onBlur={vi.fn()}
      />,
    )

    expect(screen.getByLabelText('Branch or tag (optional)')).toBeInTheDocument()
  })

  it('refreshes snapshot and invalidates router when editing the currently selected target', async () => {
    updateTargetMock.mockResolvedValue({
      success: true,
      data: { ...sampleTarget, name: 'Core API Updated' },
    })

    render(<ProjectDependenciesTab projectId={7} />)

    await screen.findByText('GHSA-1111-1111-1111')
    const snapshotCallsBefore = fetchSnapshotMock.mock.calls.length
    expect(snapshotCallsBefore).toBeGreaterThanOrEqual(1)

    fireEvent.click(screen.getByRole('button', { name: /edit core api/i }))
    const nameInput = await screen.findByLabelText(/name/i)
    fireEvent.change(nameInput, { target: { value: 'Core API Updated' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() => {
      expect(updateTargetMock).toHaveBeenCalledTimes(1)
    })
    await waitFor(() => {
      expect(fetchSnapshotMock.mock.calls.length).toBeGreaterThan(snapshotCallsBefore)
    })
    expect(routerInvalidateMock).toHaveBeenCalled()
  })

  it('honors initialTargetId prop to preselect target on deep-link', async () => {
    const secondTarget: DependencyTarget = {
      ...sampleTarget,
      id: 20,
      name: 'Background Worker',
    }
    fetchTargetsMock.mockResolvedValue([sampleTarget, secondTarget])
    fetchSnapshotMock.mockImplementation((targetId: number) =>
      Promise.resolve({
        ...sampleSnapshot,
        target: targetId === 20 ? secondTarget : sampleTarget,
      }),
    )

    render(<ProjectDependenciesTab projectId={7} initialTargetId={20} />)

    await waitFor(() => {
      expect(fetchSnapshotMock).toHaveBeenCalledWith(20, expect.any(AbortSignal))
    })
    expect(fetchTargetsMock).toHaveBeenCalledWith(7, expect.any(AbortSignal))
  })
})
