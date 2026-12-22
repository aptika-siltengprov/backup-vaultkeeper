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

vi.mock('../api/git-credentials-api', () => ({
  fetchGitCredentials: vi.fn().mockResolvedValue([]),
  createGitCredential: vi.fn(),
  updateGitCredential: vi.fn(),
  deleteGitCredential: vi.fn(),
}))

const { ProjectDependenciesTab } = await import('./project-dependencies-tab')

const scheduledTarget: DependencyTarget = {
  id: 30,
  projectId: 1,
  name: 'Scheduled API',
  sourceType: 'local',
  ecosystem: 'node',
  repoUrl: null,
  branch: null,
  gitCredentialId: null,
  localPath: '/workspace/api',
  subpath: null,
  schedule: 'daily',
  lastScanAt: '2026-12-20T10:00:00.000Z',
  lastScanStatus: 'success',
  createdAt: '2026-12-19T09:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
  latestScan: {
    id: 11,
    status: 'success',
    triggerType: 'scheduled',
    commitSha: null,
    lockfileType: 'package-lock.json',
    totalPackages: 5,
    directPackages: 2,
    outdatedMajor: 0,
    outdatedMinor: 1,
    outdatedPatch: 0,
    vulnCritical: 0,
    vulnHigh: 0,
    vulnMedium: 0,
    vulnLow: 0,
    vulnUnknown: 0,
    errorMessage: null,
    startedAt: '2026-12-20T10:00:00.000Z',
    finishedAt: '2026-12-20T10:00:04.000Z',
  },
  latestSuccessScan: null,
}

const snapshotWithMixedTriggers: DependencySnapshot = {
  target: scheduledTarget,
  latestScan: {
    ...scheduledTarget.latestScan!,
    targetId: 30,
  },
  latestSuccessScan: null,
  packages: [],
  vulnerabilities: [],
  scans: [
    {
      ...scheduledTarget.latestScan!,
      id: 11,
      targetId: 30,
      triggerType: 'scheduled',
    },
    {
      ...scheduledTarget.latestScan!,
      id: 10,
      targetId: 30,
      triggerType: 'manual',
    },
  ],
}

describe('ProjectDependenciesTab — Schedule & history trigger types', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetchTargets.mockResolvedValue([scheduledTarget])
    mockFetchSnapshot.mockResolvedValue(snapshotWithMixedTriggers)
  })

  it('displays schedule preset badge, last scan timestamp, and scheduled vs manual trigger badges in history', async () => {
    render(<ProjectDependenciesTab projectId={1} />)

    expect(await screen.findByText('Scheduled API')).toBeInTheDocument()
    expect(screen.getByText('Daily')).toBeInTheDocument()
    expect(screen.getByText(/Last scan:/i)).toBeInTheDocument()

    const historyTab = await screen.findByRole('tab', { name: /history/i })
    fireEvent.mouseDown(historyTab)
    fireEvent.click(historyTab)

    expect(await screen.findByText('scheduled')).toBeInTheDocument()
    expect(screen.getByText('manual')).toBeInTheDocument()
  })

  it('allows editing a target schedule preset from daily to weekly', async () => {
    mockUpdateTarget.mockResolvedValue({
      success: true,
      data: { ...scheduledTarget, schedule: 'weekly' },
    })

    render(<ProjectDependenciesTab projectId={1} />)

    expect(await screen.findByText('Scheduled API')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /edit scheduled api/i }))

    const dialog = await screen.findByRole('dialog')
    const scheduleTrigger = within(dialog).getByLabelText('Schedule')
    expect(scheduleTrigger).toHaveTextContent('Daily')

    fireEvent.click(scheduleTrigger)
    fireEvent.click(await screen.findByRole('option', { name: 'Weekly' }))

    mockFetchTargets.mockResolvedValueOnce([{ ...scheduledTarget, schedule: 'weekly' }])
    fireEvent.click(within(dialog).getByRole('button', { name: /save target/i }))

    await waitFor(() => {
      expect(mockUpdateTarget).toHaveBeenCalledWith(30, {
        name: 'Scheduled API',
        sourceType: 'local',
        ecosystem: 'node',
        schedule: 'weekly',
        repoUrl: null,
        branch: null,
        gitCredentialId: null,
        localPath: '/workspace/api',
        subpath: null,
      })
    })
  })
})
