import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DependencySnapshot, DependencyTarget } from '../types/dependency-types'
import type { GitCredential } from '../types/git-credential-types'

const mockFetchTargets = vi.fn()
const mockFetchSnapshot = vi.fn()
const mockCreateTarget = vi.fn()
const mockUpdateTarget = vi.fn()
const mockDeleteTarget = vi.fn()
const mockTriggerScan = vi.fn()
const mockFetchGitCredentials = vi.fn()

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
  fetchGitCredentials: (...args: unknown[]) => mockFetchGitCredentials(...args),
  createGitCredential: vi.fn(),
  updateGitCredential: vi.fn(),
  deleteGitCredential: vi.fn(),
}))

const { ProjectDependenciesTab } = await import('./project-dependencies-tab')

const sampleCredentials: GitCredential[] = [
  {
    id: 5,
    label: 'GitHub PAT',
    username: 'octocat',
    allowedOrigin: 'https://github.com',
    hasToken: true,
    tokenMasked: '••••••••',
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-20T08:00:00.000Z',
  },
]

const sampleLatestScan: NonNullable<DependencyTarget['latestScan']> = {
  id: 4,
  status: 'success',
  triggerType: 'manual',
  commitSha: 'abc1234567890def',
  lockfileType: 'package-lock.json',
  totalPackages: 10,
  directPackages: 4,
  outdatedMajor: 1,
  outdatedMinor: 0,
  outdatedPatch: 0,
  vulnCritical: 0,
  vulnHigh: 0,
  vulnMedium: 0,
  vulnLow: 0,
  vulnUnknown: 0,
  errorMessage: null,
  startedAt: '2026-12-20T10:00:00.000Z',
  finishedAt: '2026-12-20T10:00:05.000Z',
}

const gitTarget: DependencyTarget = {
  id: 21,
  projectId: 1,
  name: 'Remote API',
  sourceType: 'git',
  ecosystem: 'node',
  repoUrl: 'https://github.com/acme/remote-api.git',
  branch: 'release/v2',
  gitCredentialId: 5,
  localPath: null,
  subpath: 'apps/api',
  schedule: 'manual',
  lastScanAt: '2026-12-20T10:00:00.000Z',
  lastScanStatus: 'success',
  createdAt: '2026-12-20T09:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
  latestScan: sampleLatestScan,
  latestSuccessScan: sampleLatestScan,
}

const gitSnapshot: DependencySnapshot = {
  target: gitTarget,
  latestScan: {
    ...sampleLatestScan,
    targetId: 21,
  },
  latestSuccessScan: {
    ...sampleLatestScan,
    targetId: 21,
  },
  packages: [],
  vulnerabilities: [],
  scans: [
    {
      ...sampleLatestScan,
      targetId: 21,
    },
  ],
}

describe('ProjectDependenciesTab — Git targets', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetchGitCredentials.mockResolvedValue(sampleCredentials)
  })

  it('displays repository URL, branch, and short commit SHA in target details and scan history', async () => {
    mockFetchTargets.mockResolvedValue([gitTarget])
    mockFetchSnapshot.mockResolvedValue(gitSnapshot)

    render(<ProjectDependenciesTab projectId={1} />)

    await waitFor(() => {
      expect(screen.getByText('Remote API')).toBeInTheDocument()
    })
    expect(screen.getByText(/github\.com\/acme\/remote-api\.git/)).toBeInTheDocument()
    expect(screen.getByText('release/v2')).toBeInTheDocument()
    expect(screen.getByText('abc1234')).toBeInTheDocument()

    // Open History tab and verify commit SHA appears there too
    const historyTab = await screen.findByRole('tab', { name: /History/i })
    fireEvent.mouseDown(historyTab)
    await waitFor(() => {
      const shas = screen.getAllByText('abc1234')
      expect(shas.length).toBeGreaterThanOrEqual(2)
    })
  })

  it('creates a Git target via the dialog with optional branch, subpath, and Git credential', async () => {
    mockFetchTargets.mockResolvedValue([])
    mockCreateTarget.mockResolvedValue({ success: true, data: gitTarget })
    mockFetchSnapshot.mockResolvedValue(gitSnapshot)

    render(<ProjectDependenciesTab projectId={1} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Add Target/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Add Target/i }))

    await waitFor(() => {
      expect(screen.getByLabelText('Name')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Remote API' } })

    // Switch source to Git
    const gitRadio = screen.getByRole('button', { name: /^Git$/i })
    fireEvent.click(gitRadio)

    await waitFor(() => {
      expect(screen.getByLabelText('Repository URL')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText('Repository URL'), {
      target: { value: 'https://github.com/acme/remote-api.git' },
    })
    fireEvent.change(screen.getByLabelText(/Branch/i), { target: { value: 'release/v2' } })
    fireEvent.change(screen.getByLabelText(/Subpath/i), { target: { value: 'apps/api' } })

    // Select GitHub PAT from Git Credential dropdown
    fireEvent.click(screen.getByLabelText('Git Credential'))
    fireEvent.click(await screen.findByRole('option', { name: 'GitHub PAT (https://github.com)' }))

    fireEvent.click(screen.getByRole('button', { name: /^Add Target$/i }))

    await waitFor(() => {
      expect(mockCreateTarget).toHaveBeenCalledWith(1, {
        name: 'Remote API',
        sourceType: 'git',
        ecosystem: 'node',
        schedule: 'daily',
        repoUrl: 'https://github.com/acme/remote-api.git',
        branch: 'release/v2',
        gitCredentialId: 5,
        localPath: null,
        subpath: 'apps/api',
      })
    })
  })
})
