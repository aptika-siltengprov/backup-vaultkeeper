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

const nodeTarget: DependencyTarget = {
  id: 1,
  projectId: 1,
  name: 'Web UI',
  sourceType: 'local',
  ecosystem: 'node',
  repoUrl: null,
  branch: null,
  gitCredentialId: null,
  localPath: '/workspace/mono',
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
    totalPackages: 2,
    directPackages: 2,
    outdatedMajor: 0,
    outdatedMinor: 0,
    outdatedPatch: 0,
    vulnCritical: 0,
    vulnHigh: 0,
    vulnMedium: 0,
    vulnLow: 0,
    vulnUnknown: 0,
    errorMessage: null,
    startedAt: '2026-12-20T10:00:00.000Z',
    finishedAt: '2026-12-20T10:00:02.000Z',
  },
  latestSuccessScan: null,
}

const goTarget: DependencyTarget = {
  ...nodeTarget,
  id: 2,
  name: 'Go API',
  ecosystem: 'go',
  subpath: 'services/api',
  latestScan: {
    ...nodeTarget.latestScan!,
    id: 2,
    lockfileType: 'go.sum',
    outdatedMinor: 1,
    vulnHigh: 1,
  },
}

const phpTarget: DependencyTarget = {
  ...nodeTarget,
  id: 3,
  name: 'Billing PHP',
  ecosystem: 'php',
  subpath: 'services/billing',
  latestScan: {
    ...nodeTarget.latestScan!,
    id: 3,
    lockfileType: 'composer.lock',
    outdatedMajor: 1,
    vulnCritical: 1,
  },
}

const goSnapshot: DependencySnapshot = {
  target: goTarget,
  latestScan: { ...goTarget.latestScan!, targetId: 2, commitSha: null },
  latestSuccessScan: null,
  packages: [
    {
      id: 10,
      targetId: 2,
      name: 'github.com/gin-gonic/gin',
      currentVersion: '1.9.1',
      latestVersion: '1.10.0',
      updateType: 'minor',
      isDirect: true,
      isDev: false,
      ecosystem: 'go',
    },
  ],
  vulnerabilities: [
    {
      id: 10,
      targetId: 2,
      packageName: 'golang.org/x/net',
      installedVersion: '0.17.0',
      advisoryId: 'GO-2023-2102',
      aliases: ['CVE-2023-44487'],
      severity: 'high',
      fixedVersion: '0.17.1',
      summary: 'HTTP/2 rapid reset DoS',
      referenceUrl: 'https://pkg.go.dev/vuln/GO-2023-2102',
    },
  ],
  scans: [],
}

const emptySnapshot = (target: DependencyTarget): DependencySnapshot => ({
  target,
  latestScan: { ...target.latestScan!, targetId: target.id, commitSha: null },
  latestSuccessScan: null,
  packages: [],
  vulnerabilities: [],
  scans: [],
})

describe('ProjectDependenciesTab — Go & PHP ecosystems', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetchTargets.mockResolvedValue([nodeTarget, goTarget, phpTarget])
    mockFetchSnapshot.mockImplementation(async (targetId: number) => {
      if (targetId === 2) return goSnapshot
      if (targetId === 3) return emptySnapshot(phpTarget)
      return emptySnapshot(nodeTarget)
    })
  })

  it('displays Node, Go, and PHP ecosystem badges and filters targets by ecosystem', async () => {
    render(<ProjectDependenciesTab projectId={1} />)

    expect(await screen.findByText('Web UI')).toBeInTheDocument()
    expect(screen.getByText('Go API')).toBeInTheDocument()
    expect(screen.getByText('Billing PHP')).toBeInTheDocument()

    expect(screen.getByText('Node')).toBeInTheDocument()
    expect(screen.getByText('Go')).toBeInTheDocument()
    expect(screen.getByText('PHP')).toBeInTheDocument()

    // Filter targets to Go
    fireEvent.click(screen.getByRole('combobox', { name: /ecosystem/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'Go' }))

    expect(screen.getByText('Go API')).toBeInTheDocument()
    expect(screen.queryByText('Web UI')).not.toBeInTheDocument()
    expect(screen.queryByText('Billing PHP')).not.toBeInTheDocument()

    // Go vulnerability details render consistently
    expect(await screen.findByText('GO-2023-2102')).toBeInTheDocument()
    expect(screen.getByText('HTTP/2 rapid reset DoS')).toBeInTheDocument()
    expect(screen.getByText('0.17.1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /advisory/i })).toHaveAttribute(
      'href',
      'https://pkg.go.dev/vuln/GO-2023-2102',
    )

    // Go outdated package renders on Packages tab
    const packagesTab = screen.getByRole('tab', { name: /packages/i })
    fireEvent.mouseDown(packagesTab)
    fireEvent.click(packagesTab)
    expect(await screen.findByText('github.com/gin-gonic/gin')).toBeInTheDocument()
    expect(screen.getByText('1.10.0')).toBeInTheDocument()
  })

  it('allows selecting PHP ecosystem when creating a dependency target', async () => {
    mockFetchTargets.mockResolvedValueOnce([])
    mockCreateTarget.mockResolvedValue({ success: true, data: phpTarget })

    render(<ProjectDependenciesTab projectId={1} />)

    expect(await screen.findByText('No dependency targets configured')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /add target/i }))

    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/^name$/i), {
      target: { value: 'Billing PHP' },
    })

    fireEvent.click(within(dialog).getByRole('combobox', { name: /ecosystem/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'PHP' }))

    fireEvent.change(within(dialog).getByLabelText(/local path/i), {
      target: { value: '/workspace/mono' },
    })
    fireEvent.change(within(dialog).getByLabelText(/subpath/i), {
      target: { value: 'services/billing' },
    })

    mockFetchTargets.mockResolvedValueOnce([phpTarget])
    fireEvent.click(within(dialog).getByRole('button', { name: /^add target$/i }))

    await waitFor(() => {
      expect(mockCreateTarget).toHaveBeenCalledWith(1, {
        name: 'Billing PHP',
        sourceType: 'local',
        ecosystem: 'php',
        schedule: 'daily',
        repoUrl: null,
        branch: null,
        gitCredentialId: null,
        localPath: '/workspace/mono',
        subpath: 'services/billing',
      })
    })
  })

  it('allows changing an existing target ecosystem in the Edit dialog', async () => {
    const updatedTarget: DependencyTarget = { ...nodeTarget, ecosystem: 'go' }
    mockUpdateTarget.mockResolvedValue({ success: true, data: updatedTarget })

    render(<ProjectDependenciesTab projectId={1} />)

    expect(await screen.findByText('Web UI')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Web UI' }))

    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('combobox', { name: /ecosystem/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'Go' }))

    mockFetchTargets.mockResolvedValueOnce([updatedTarget, goTarget, phpTarget])
    fireEvent.click(within(dialog).getByRole('button', { name: /^save target$/i }))

    await waitFor(() => {
      expect(mockUpdateTarget).toHaveBeenCalledWith(1, {
        name: 'Web UI',
        sourceType: 'local',
        ecosystem: 'go',
        schedule: 'manual',
        repoUrl: null,
        branch: null,
        gitCredentialId: null,
        localPath: '/workspace/mono',
        subpath: 'apps/web',
      })
    })
  })
})
