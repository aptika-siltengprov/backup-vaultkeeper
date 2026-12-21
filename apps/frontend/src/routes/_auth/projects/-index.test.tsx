import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { AllProjectsView, type ProjectHubSummaryItem } from '@/features/project-hub'

const {
  fetchProjectHubSummariesMock,
  pinProjectMock,
  unpinProjectMock,
  notifyProjectHubChangedMock,
  archiveProjectMock,
  deleteProjectMock,
  getProjectMock,
  triggerBackupMock,
} = vi.hoisted(() => ({
  fetchProjectHubSummariesMock: vi.fn(),
  pinProjectMock: vi.fn(),
  unpinProjectMock: vi.fn(),
  notifyProjectHubChangedMock: vi.fn(),
  archiveProjectMock: vi.fn(),
  deleteProjectMock: vi.fn(),
  getProjectMock: vi.fn(),
  triggerBackupMock: vi.fn(),
}))

vi.mock('@/features/project-hub/api/project-hub-api', () => ({
  fetchProjectHubSummaries: fetchProjectHubSummariesMock,
  pinProject: pinProjectMock,
  unpinProject: unpinProjectMock,
}))

vi.mock('@/features/project-hub/lib/project-hub-events', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/project-hub/lib/project-hub-events')>()
  return {
    ...actual,
    notifyProjectHubChanged: notifyProjectHubChangedMock,
  }
})

vi.mock('@/features/projects', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/projects')>()
  return {
    ...actual,
    archiveProject: archiveProjectMock,
    deleteProject: deleteProjectMock,
    getProject: getProjectMock,
  }
})

vi.mock('@/features/backup', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/backup')>()
  return {
    ...actual,
    triggerBackup: triggerBackupMock,
  }
})

const sampleProjects: ProjectHubSummaryItem[] = [
  {
    id: 1,
    name: 'Alpha App',
    key: 'ALP',
    description: 'Primary app',
    logoUrl: null,
    tags: ['core', 'prod'],
    updatedAt: '2026-11-17T10:00:00.000Z',
    pinned: true,
    pinnedAt: '2026-11-17T08:00:00.000Z',
    tasks: {
      activeCount: 5,
      overdueCount: 1,
      inProgressCount: 2,
      nextMilestone: { id: 10, title: 'v1.0', dueDate: '2026-12-01' },
    },
    backup: {
      configured: true,
      lastJobStatus: 'success',
      lastJobAt: '2026-11-17T06:00:00.000Z',
      nextScheduleRun: '2026-11-18T00:00:00.000Z',
      defaultStorageTargetName: 'S3 Main',
    },
    uptime: {
      configured: true,
      health: 'up',
      monitorsUp: 3,
      monitorsTotal: 3,
      openIncidents: 0,
    },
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
  {
    id: 2,
    name: 'Beta Service',
    key: 'BET',
    description: 'Secondary service',
    logoUrl: null,
    tags: ['infra'],
    updatedAt: '2026-11-16T10:00:00.000Z',
    pinned: false,
    pinnedAt: null,
    tasks: {
      activeCount: 0,
      overdueCount: 0,
      inProgressCount: 0,
      nextMilestone: null,
    },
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
]

async function renderAllProjectsRoute() {
  const rootRoute = createRootRoute({
    component: () => <Outlet />,
  })

  const projectsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects',
    component: AllProjectsView,
  })

  const projectDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/$projectId',
    component: () => <div data-testid="project-detail-page">Detail</div>,
  })

  const routeTree = rootRoute.addChildren([projectsRoute, projectDetailRoute])
  const history = createMemoryHistory({ initialEntries: ['/projects'] })
  const router = createRouter({ routeTree, history })

  const rendered = render(<RouterProvider router={router} />)
  return { ...rendered, router }
}

describe('AllProjectsRoute (/projects)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    fetchProjectHubSummariesMock.mockResolvedValue(sampleProjects)
    pinProjectMock.mockResolvedValue({ success: true, data: undefined })
    unpinProjectMock.mockResolvedValue({ success: true, data: undefined })
    archiveProjectMock.mockResolvedValue({ ok: true })
    deleteProjectMock.mockResolvedValue({ ok: true })
    getProjectMock.mockResolvedValue({
      id: 1,
      name: 'Alpha App',
      key: 'ALP',
      description: 'Primary app',
      logoPath: null,
      tags: ['core', 'prod'],
      archivedAt: null,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-17T10:00:00.000Z',
    })
    triggerBackupMock.mockResolvedValue({ ok: true })
  })

  it('renders Wide Card view by default with Tasks, Backup, Uptime strips and unconfigured shortcuts', async () => {
    await renderAllProjectsRoute()

    expect(await screen.findByText('Alpha App')).toBeInTheDocument()
    expect(screen.getByText('ALP')).toBeInTheDocument()
    expect(screen.getByText('Beta Service')).toBeInTheDocument()

    // Unconfigured domains show "Not configured"
    expect(screen.getAllByText(/not configured/i).length).toBeGreaterThanOrEqual(2)
  })

  it('switches to Table Display Style and persists choice in localStorage', async () => {
    await renderAllProjectsRoute()
    await screen.findByText('Alpha App')

    const tableToggle = screen.getByRole('button', { name: /table/i })
    fireEvent.click(tableToggle)

    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(localStorage.getItem('project-hub:display-style')).toBe('table')
  })

  it('filters by search and tag', async () => {
    await renderAllProjectsRoute()
    await screen.findByText('Alpha App')

    fireEvent.click(screen.getByRole('combobox', { name: 'Search' }))
    const searchInput = screen.getByPlaceholderText(/search projects/i)
    fireEvent.change(searchInput, { target: { value: 'BET' } })

    expect(screen.queryByText('Alpha App')).not.toBeInTheDocument()
    expect(screen.getByText('Beta Service')).toBeInTheDocument()

    fireEvent.change(searchInput, { target: { value: '' } })
    expect(screen.getByText('Alpha App')).toBeInTheDocument()
  })

  it('navigates to detail on card click and ?tab= on strip click', async () => {
    const { router } = await renderAllProjectsRoute()
    await screen.findByText('Alpha App')

    const tasksStrip = screen.getAllByRole('button', { name: /Tasks/i })[0]
    fireEvent.click(tasksStrip)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/projects/1')
      expect(router.state.location.searchStr).toContain('tab=tasks')
    })
  })

  it('toggles pin and notifies sidebar', async () => {
    await renderAllProjectsRoute()
    await screen.findByText('Beta Service')

    const pinButton = screen.getByRole('button', { name: 'Pin Beta Service' })
    fireEvent.click(pinButton)

    await waitFor(() => {
      expect(pinProjectMock).toHaveBeenCalledWith(2)
      expect(notifyProjectHubChangedMock).toHaveBeenCalled()
    })
  })

  it('shows empty and error states', async () => {
    fetchProjectHubSummariesMock.mockResolvedValueOnce([])
    await renderAllProjectsRoute()
    expect(await screen.findByText(/no projects/i)).toBeInTheDocument()

    fetchProjectHubSummariesMock.mockRejectedValueOnce(new Error('Network down'))
    await renderAllProjectsRoute()
    expect(await screen.findByText(/failed to load projects/i)).toBeInTheDocument()
  })
})
