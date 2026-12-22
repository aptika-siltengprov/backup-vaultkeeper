import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DependencySnapshot, DependencyTarget } from '../types/dependency-types'

const mockFetchTargets = vi.fn()
const mockFetchSnapshot = vi.fn()
const mockCreateTarget = vi.fn()
const mockUpdateTarget = vi.fn()
const mockDeleteTarget = vi.fn()
const mockTriggerScan = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ invalidate: vi.fn().mockResolvedValue(undefined) }),
}))

vi.mock('../api/dependencies-api', () => ({
  fetchDependencyTargets: (...args: unknown[]) => mockFetchTargets(...args),
  fetchDependencySnapshot: (...args: unknown[]) => mockFetchSnapshot(...args),
  createDependencyTarget: (...args: unknown[]) => mockCreateTarget(...args),
  updateDependencyTarget: (...args: unknown[]) => mockUpdateTarget(...args),
  deleteDependencyTarget: (...args: unknown[]) => mockDeleteTarget(...args),
  triggerDependencyScan: (...args: unknown[]) => mockTriggerScan(...args),
}))

const { ProjectDependenciesTab } = await import('./project-dependencies-tab')

const baseTarget: DependencyTarget = {
  id: 10,
  projectId: 1,
  name: 'Frontend',
  sourceType: 'local',
  ecosystem: 'node',
  repoUrl: null,
  branch: null,
  gitCredentialId: null,
  localPath: '/workspace/app',
  subpath: 'apps/web',
  schedule: 'manual',
  lastScanAt: '2026-12-20T10:00:00.000Z',
  lastScanStatus: 'success',
  createdAt: '2026-12-20T09:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
  latestScan: {
    id: 1,
    status: 'success',
    triggerType: 'manual',
    commitSha: null,
    lockfileType: 'pnpm-lock.yaml',
    totalPackages: 3,
    directPackages: 2,
    outdatedMajor: 1,
    outdatedMinor: 1,
    outdatedPatch: 0,
    vulnCritical: 1,
    vulnHigh: 0,
    vulnMedium: 1,
    vulnLow: 0,
    vulnUnknown: 0,
    errorMessage: null,
    startedAt: '2026-12-20T10:00:00.000Z',
    finishedAt: '2026-12-20T10:00:05.000Z',
  },
  latestSuccessScan: null,
}

const baseSnapshot: DependencySnapshot = {
  target: baseTarget,
  latestScan: {
    ...baseTarget.latestScan!,
    targetId: 10,
    commitSha: null,
  },
  latestSuccessScan: null,
  packages: [
    {
      id: 1,
      targetId: 10,
      name: 'express',
      currentVersion: '4.18.2',
      latestVersion: '5.0.0',
      updateType: 'major',
      isDirect: true,
      isDev: false,
      ecosystem: 'node',
    },
    {
      id: 2,
      targetId: 10,
      name: 'vitest',
      currentVersion: '1.2.0',
      latestVersion: '1.6.0',
      updateType: 'minor',
      isDirect: true,
      isDev: true,
      ecosystem: 'node',
    },
    {
      id: 3,
      targetId: 10,
      name: 'lodash',
      currentVersion: '4.17.21',
      latestVersion: '4.17.21',
      updateType: 'none',
      isDirect: false,
      isDev: false,
      ecosystem: 'node',
    },
  ],
  vulnerabilities: [
    {
      id: 1,
      targetId: 10,
      packageName: 'semver',
      installedVersion: '5.7.1',
      advisoryId: 'GHSA-crit-0001',
      aliases: ['CVE-2022-25883'],
      severity: 'critical',
      fixedVersion: '5.7.2',
      summary: 'Critical ReDoS vulnerability',
      referenceUrl: 'https://osv.dev/vulnerability/GHSA-crit-0001',
    },
    {
      id: 2,
      targetId: 10,
      packageName: 'qs',
      installedVersion: '6.5.2',
      advisoryId: 'GHSA-med-0002',
      aliases: [],
      severity: 'medium',
      fixedVersion: '6.5.3',
      summary: 'Prototype pollution in qs',
      referenceUrl: 'https://osv.dev/vulnerability/GHSA-med-0002',
    },
  ],
  scans: [
    {
      id: 2,
      targetId: 10,
      status: 'failed',
      triggerType: 'manual',
      commitSha: null,
      lockfileType: null,
      totalPackages: 0,
      directPackages: 0,
      outdatedMajor: 0,
      outdatedMinor: 0,
      outdatedPatch: 0,
      vulnCritical: 0,
      vulnHigh: 0,
      vulnMedium: 0,
      vulnLow: 0,
      vulnUnknown: 0,
      errorMessage: 'package.json not found in /workspace/app/apps/web',
      startedAt: '2026-12-20T11:00:00.000Z',
      finishedAt: '2026-12-20T11:00:01.000Z',
    },
    {
      ...baseTarget.latestScan!,
      targetId: 10,
      commitSha: null,
    },
  ],
}

describe('ProjectDependenciesTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetchTargets.mockReset()
    mockFetchSnapshot.mockReset()
    mockFetchTargets.mockResolvedValue([baseTarget])
    mockFetchSnapshot.mockResolvedValue(baseSnapshot)
  })

  it('renders empty state and creates a local Node dependency target', async () => {
    mockFetchTargets.mockResolvedValueOnce([])
    mockCreateTarget.mockResolvedValue({ success: true, data: baseTarget })

    render(<ProjectDependenciesTab projectId={1} />)

    expect(await screen.findByText('No dependency targets configured')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /add target/i }))

    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/^name$/i), { target: { value: 'Frontend' } })
    fireEvent.change(within(dialog).getByLabelText(/local path/i), {
      target: { value: '/workspace/app' },
    })
    fireEvent.change(within(dialog).getByLabelText(/subpath/i), { target: { value: 'apps/web' } })

    mockFetchTargets.mockResolvedValueOnce([baseTarget])
    fireEvent.click(within(dialog).getByRole('button', { name: /^add target$/i }))

    await waitFor(() => {
      expect(mockCreateTarget).toHaveBeenCalledWith(1, {
        name: 'Frontend',
        sourceType: 'local',
        ecosystem: 'node',
        schedule: 'daily',
        repoUrl: null,
        branch: null,
        gitCredentialId: null,
        localPath: '/workspace/app',
        subpath: 'apps/web',
      })
    })
    expect(await screen.findByText('Frontend')).toBeInTheDocument()
  })

  it('triggers manual scan, edits, and deletes a target', async () => {
    mockTriggerScan.mockResolvedValue({
      success: true,
      data: { ...baseSnapshot.latestScan, id: 3, status: 'success' },
    })
    mockUpdateTarget.mockResolvedValue({
      success: true,
      data: { ...baseTarget, name: 'Web UI' },
    })
    mockDeleteTarget.mockResolvedValue({
      success: true,
      data: { message: 'Deleted' },
    })

    render(<ProjectDependenciesTab projectId={1} />)

    expect(await screen.findByText('Frontend')).toBeInTheDocument()

    // Manual scan
    fireEvent.click(screen.getByRole('button', { name: /scan now frontend/i }))
    await waitFor(() => {
      expect(mockTriggerScan).toHaveBeenCalledWith(10)
    })

    // Edit target
    fireEvent.click(screen.getByRole('button', { name: /edit frontend/i }))
    const editDialog = await screen.findByRole('dialog')
    fireEvent.change(within(editDialog).getByLabelText(/^name$/i), { target: { value: 'Web UI' } })
    fireEvent.click(within(editDialog).getByRole('button', { name: /save target/i }))
    await waitFor(() => {
      expect(mockUpdateTarget).toHaveBeenCalledWith(10, {
        name: 'Web UI',
        sourceType: 'local',
        ecosystem: 'node',
        schedule: 'manual',
        repoUrl: null,
        branch: null,
        gitCredentialId: null,
        localPath: '/workspace/app',
        subpath: 'apps/web',
      })
    })

    // Delete target
    fireEvent.click(screen.getByRole('button', { name: /delete frontend/i }))
    const confirmDialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /^delete$/i }))
    await waitFor(() => {
      expect(mockDeleteTarget).toHaveBeenCalledWith(10)
    })
  })

  it('filters vulnerabilities by severity and packages by update type, dev scope, and search, and displays scan history errors', async () => {
    render(<ProjectDependenciesTab projectId={1} />)

    expect(await screen.findByText('GHSA-crit-0001')).toBeInTheDocument()
    expect(screen.getByText('GHSA-med-0002')).toBeInTheDocument()

    // Filter vulnerabilities by severity = Critical
    fireEvent.click(screen.getByRole('combobox', { name: 'Severity' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Critical' }))
    expect(screen.getByText('GHSA-crit-0001')).toBeInTheDocument()
    expect(screen.queryByText('GHSA-med-0002')).not.toBeInTheDocument()
    // Clear severity filter
    fireEvent.click(screen.getByTitle('Clear filter'))

    // Switch to Packages tab
    const packagesTab = screen.getByRole('tab', { name: /packages/i })
    fireEvent.mouseDown(packagesTab)
    fireEvent.click(packagesTab)

    expect(await screen.findByText('express')).toBeInTheDocument()
    expect(screen.getByText('vitest')).toBeInTheDocument()
    expect(screen.getByText('dev')).toBeInTheDocument()

    // Filter by Scope = Dev
    fireEvent.click(screen.getByRole('combobox', { name: 'Scope' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Dev' }))
    expect(screen.getByText('vitest')).toBeInTheDocument()
    expect(screen.queryByText('express')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTitle('Clear filter'))

    // Filter by Update = Major
    fireEvent.click(screen.getByRole('combobox', { name: 'Update' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Major' }))
    expect(screen.getByText('express')).toBeInTheDocument()
    expect(screen.queryByText('vitest')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTitle('Clear filter'))

    // Filter by Search
    fireEvent.click(screen.getByRole('combobox', { name: 'Search' }))
    fireEvent.change(await screen.findByPlaceholderText(/search packages/i), {
      target: { value: 'lodash' },
    })
    expect(screen.getByText('lodash')).toBeInTheDocument()
    expect(screen.queryByText('express')).not.toBeInTheDocument()

    // Switch to History tab and verify error message
    const historyTab = screen.getByRole('tab', { name: /history/i })
    fireEvent.mouseDown(historyTab)
    fireEvent.click(historyTab)
    expect(
      await screen.findByText('package.json not found in /workspace/app/apps/web'),
    ).toBeInTheDocument()
  })

  it('shows read-only state when project is archived', async () => {
    render(<ProjectDependenciesTab projectId={1} isArchived />)

    expect(await screen.findByRole('note')).toHaveTextContent(/read-only/i)
    expect(screen.getByRole('button', { name: /scan now frontend/i })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /edit frontend/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /delete frontend/i })).not.toBeInTheDocument()
  })

  it('shows loading state and clears stale snapshot when switching targets', async () => {
    const secondTarget: DependencyTarget = {
      ...baseTarget,
      id: 20,
      name: 'Backend',
      subpath: 'apps/api',
    }
    const secondSnapshot: DependencySnapshot = {
      ...baseSnapshot,
      target: secondTarget,
      latestScan: {
        ...baseSnapshot.latestScan!,
        id: 5,
        targetId: 20,
      },
      vulnerabilities: [
        {
          id: 99,
          targetId: 20,
          packageName: 'fastify',
          installedVersion: '4.0.0',
          advisoryId: 'GHSA-api-9999',
          aliases: [],
          severity: 'high',
          fixedVersion: '4.1.0',
          summary: 'Backend vulnerability',
          referenceUrl: null,
        },
      ],
    }

    let resolveSecondSnapshot!: (value: DependencySnapshot) => void
    const secondPromise = new Promise<DependencySnapshot>((resolve) => {
      resolveSecondSnapshot = resolve
    })

    mockFetchTargets.mockResolvedValue([baseTarget, secondTarget])
    mockFetchSnapshot.mockResolvedValueOnce(baseSnapshot).mockReturnValueOnce(secondPromise)

    render(<ProjectDependenciesTab projectId={1} />)

    expect(await screen.findByText('GHSA-crit-0001')).toBeInTheDocument()

    // Switch to Backend target
    fireEvent.click(screen.getByText('Backend'))

    // Stale Frontend vulnerability should be gone while Backend snapshot is loading
    expect(screen.queryByText('GHSA-crit-0001')).not.toBeInTheDocument()
    expect(screen.queryByText('GHSA-api-9999')).not.toBeInTheDocument()

    resolveSecondSnapshot(secondSnapshot)
    expect(await screen.findByText('GHSA-api-9999')).toBeInTheDocument()
  })

  it('filters vulnerabilities by dev vs runtime scope when package metadata is known and keeps unknown packages', async () => {
    const snapshotWithScopedVulns: DependencySnapshot = {
      ...baseSnapshot,
      vulnerabilities: [
        {
          id: 1,
          targetId: 10,
          packageName: 'express',
          installedVersion: '4.18.2',
          advisoryId: 'GHSA-runtime-1',
          aliases: [],
          severity: 'high',
          fixedVersion: '4.19.0',
          summary: 'Runtime advisory',
          referenceUrl: null,
        },
        {
          id: 2,
          targetId: 10,
          packageName: 'vitest',
          installedVersion: '1.2.0',
          advisoryId: 'GHSA-dev-2',
          aliases: [],
          severity: 'medium',
          fixedVersion: '1.3.0',
          summary: 'Dev advisory',
          referenceUrl: null,
        },
        {
          id: 3,
          targetId: 10,
          packageName: 'unknown-pkg',
          installedVersion: '1.0.0',
          advisoryId: 'GHSA-unknown-3',
          aliases: [],
          severity: 'low',
          fixedVersion: '1.0.1',
          summary: 'Unknown scope advisory',
          referenceUrl: null,
        },
      ],
    }

    mockFetchSnapshot.mockResolvedValue(snapshotWithScopedVulns)
    render(<ProjectDependenciesTab projectId={1} />)

    expect(await screen.findByText('GHSA-runtime-1')).toBeInTheDocument()
    expect(screen.getByText('GHSA-dev-2')).toBeInTheDocument()
    expect(screen.getByText('GHSA-unknown-3')).toBeInTheDocument()

    // Filter by Scope = Dev
    fireEvent.click(screen.getByRole('combobox', { name: 'Scope' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Dev' }))
    expect(screen.queryByText('GHSA-runtime-1')).not.toBeInTheDocument()
    expect(screen.getByText('GHSA-dev-2')).toBeInTheDocument()
    expect(screen.getByText('GHSA-unknown-3')).toBeInTheDocument()

    // Clear and filter by Scope = Runtime
    fireEvent.click(screen.getByTitle('Clear filter'))
    fireEvent.click(screen.getByRole('combobox', { name: 'Scope' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Runtime' }))
    expect(screen.getByText('GHSA-runtime-1')).toBeInTheDocument()
    expect(screen.queryByText('GHSA-dev-2')).not.toBeInTheDocument()
    expect(screen.getByText('GHSA-unknown-3')).toBeInTheDocument()
  })
})
