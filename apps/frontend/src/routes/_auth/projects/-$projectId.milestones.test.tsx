import { fetchProject } from '@/services/fetch-project'
import { fetchProjectTasks } from '@/services/fetch-tasks'
import { createMilestone } from '@/services/create-milestone'
import { deleteMilestone } from '@/services/delete-milestone'
import { fetchProjectMilestones } from '@/services/fetch-project-milestones'
import { updateMilestone } from '@/services/update-milestone'
import type { MilestoneWithCounts, ProjectDetails } from '@/types'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route as authLayoutRoute, RootLayout } from '../../_auth'
import { Route as projectRouteConfig } from './$projectId'

const mockGetSession = vi.fn()

vi.mock(
  import('@/lib/auth-client'),
  () =>
    ({
      authClient: {
        getSession: (...args: unknown[]) => mockGetSession(...args),
        signOut: vi.fn(),
      },
      useSession: () => ({
        data: {
          session: { id: 'sess-1' },
          user: { name: 'Operator', email: 'op@mail.local' },
        },
        isPending: false,
      }),
    }) as unknown as Partial<typeof import('@/lib/auth-client')>,
)

vi.mock('@/services/fetch-project', () => ({
  fetchProject: vi.fn(),
}))

vi.mock('@/services/fetch-projects', () => ({
  fetchProjects: vi.fn().mockResolvedValue([]),
}))

vi.mock('@/services/fetch-tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/fetch-tasks')>()
  return {
    ...actual,
    fetchProjectTasks: vi.fn().mockResolvedValue([]),
  }
})

vi.mock('@/services/fetch-project-milestones', () => ({
  fetchProjectMilestones: vi.fn(),
}))

vi.mock('@/services/create-milestone', () => ({
  createMilestone: vi.fn(),
}))

vi.mock('@/services/update-milestone', () => ({
  updateMilestone: vi.fn(),
}))

vi.mock('@/services/delete-milestone', () => ({
  deleteMilestone: vi.fn(),
}))

const activeProject: ProjectDetails = {
  id: 1,
  name: 'Task Manager',
  key: 'TM',
  emoji: '📦',
  overviewMarkdown: '',
  taskSeq: 2,
  archivedAt: null,
  createdAt: '2026-11-12T00:00:00.000Z',
  updatedAt: '2026-11-12T00:00:00.000Z',
  activeTaskCount: 2,
  archivedTaskCount: 0,
}

const openMilestone: MilestoneWithCounts = {
  id: 10,
  projectId: 1,
  name: 'v1.0 Launch',
  targetDate: '2026-12-01',
  state: 'open',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  totalTaskCount: 5,
  unfinishedTaskCount: 3,
}

const closedMilestone: MilestoneWithCounts = {
  id: 11,
  projectId: 1,
  name: 'Alpha',
  targetDate: null,
  state: 'closed',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-15T00:00:00.000Z',
  totalTaskCount: 4,
  unfinishedTaskCount: 0,
}

function renderProjectMilestones(initialRoute = '/projects/1?tab=milestones') {
  const rootRoute = createRootRoute({ component: Outlet })

  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    component: RootLayout,
  })

  const projectRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/projects/$projectId',
    validateSearch: projectRouteConfig.options.validateSearch,
    loader: async ({ params }: { params: { projectId: string } }) => ({
      projectPromise: fetchProject(Number(params.projectId)),
      tasksPromise: fetchProjectTasks(Number(params.projectId)),
      milestonesPromise: fetchProjectMilestones(Number(params.projectId)),
    }),
    component: projectRouteConfig.options.component,
    errorComponent: projectRouteConfig.options.errorComponent,
  })

  const routeTree = rootRoute.addChildren([authRoute.addChildren([projectRoute])])
  const history = createMemoryHistory({ initialEntries: [initialRoute] })
  const router = createRouter({ routeTree, history })

  return render(<RouterProvider router={router} />)
}

describe('Project Milestones tab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSession.mockResolvedValue({
      data: { session: { id: 'sess-1' }, user: { name: 'Operator' } },
    })
    vi.mocked(fetchProject).mockResolvedValue(activeProject)
    vi.mocked(fetchProjectTasks).mockResolvedValue([])
    vi.mocked(fetchProjectMilestones).mockResolvedValue([openMilestone, closedMilestone])
  })

  it('lists open and closed milestones with target dates and task progress counts', async () => {
    renderProjectMilestones()

    expect(await screen.findByText('v1.0 Launch', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText('Alpha')).toBeInTheDocument()
    expect(screen.getByText('2 / 5 done')).toBeInTheDocument()
    expect(screen.getByText('4 / 4 done')).toBeInTheDocument()
    expect(screen.getByText(/Dec 1, 2026/)).toBeInTheDocument()
  })

  it('creates a new milestone with name and optional target date', async () => {
    vi.mocked(createMilestone).mockResolvedValue({
      success: true,
      data: {
        id: 12,
        projectId: 1,
        name: 'v1.1 Polish',
        targetDate: '2026-12-20',
        state: 'open',
        createdAt: '2026-11-12T00:00:00.000Z',
        updatedAt: '2026-11-12T00:00:00.000Z',
      },
    })

    renderProjectMilestones()
    await screen.findByText('v1.0 Launch', {}, { timeout: 5000 })
    fireEvent.click(screen.getByRole('button', { name: /new milestone/i }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/name/i), {
      target: { value: 'v1.1 Polish' },
    })
    fireEvent.change(within(dialog).getByLabelText(/target date/i), {
      target: { value: '2026-12-20' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: /create milestone/i }))

    await waitFor(() => {
      expect(createMilestone).toHaveBeenCalledWith(1, {
        name: 'v1.1 Polish',
        targetDate: '2026-12-20',
      })
    })
  })

  it('edits an existing milestone name and target date', async () => {
    vi.mocked(updateMilestone).mockResolvedValue({
      success: true,
      data: { ...openMilestone, name: 'v1.0 GA', targetDate: '2026-12-15' },
    })

    renderProjectMilestones()
    await screen.findByText('v1.0 Launch', {}, { timeout: 5000 })
    const row = screen.getByTestId('milestone-row-10')
    fireEvent.click(within(row).getByRole('button', { name: /edit/i }))

    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/name/i), {
      target: { value: 'v1.0 GA' },
    })
    fireEvent.change(within(dialog).getByLabelText(/target date/i), {
      target: { value: '2026-12-15' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: /save/i }))

    await waitFor(() => {
      expect(updateMilestone).toHaveBeenCalledWith(10, {
        name: 'v1.0 GA',
        targetDate: '2026-12-15',
      })
    })
  })

  it('prompts confirmation with unfinished task count when closing returns 409, then closes with force: true', async () => {
    vi.mocked(updateMilestone)
      .mockResolvedValueOnce({
        success: false,
        error: 'Milestone has unfinished tasks',
        unfinishedTaskCount: 3,
      })
      .mockResolvedValueOnce({
        success: true,
        data: { ...openMilestone, state: 'closed' },
      })

    renderProjectMilestones()
    await screen.findByText('v1.0 Launch', {}, { timeout: 5000 })

    const row = screen.getByTestId('milestone-row-10')
    fireEvent.click(within(row).getByRole('button', { name: /close/i }))

    const alertDialog = await screen.findByRole('alertdialog')
    expect(within(alertDialog).getByText(/3 unfinished task/i)).toBeInTheDocument()

    fireEvent.click(within(alertDialog).getByRole('button', { name: /close milestone/i }))

    await waitFor(() => {
      expect(updateMilestone).toHaveBeenNthCalledWith(1, 10, { state: 'closed' })
      expect(updateMilestone).toHaveBeenNthCalledWith(2, 10, { state: 'closed', force: true })
    })
  })

  it('reopens a closed milestone and permanently deletes a milestone after confirmation', async () => {
    vi.mocked(updateMilestone).mockResolvedValue({
      success: true,
      data: { ...closedMilestone, state: 'open' },
    })
    vi.mocked(deleteMilestone).mockResolvedValue({ success: true })

    renderProjectMilestones()
    await screen.findByText('Alpha', {}, { timeout: 5000 })

    const closedRow = screen.getByTestId('milestone-row-11')
    fireEvent.click(within(closedRow).getByRole('button', { name: /reopen/i }))

    await waitFor(() => {
      expect(updateMilestone).toHaveBeenCalledWith(11, { state: 'open' })
    })
    await waitFor(() => {
      expect(fetchProjectMilestones).toHaveBeenCalledTimes(2)
    })
    const refreshedClosedRow = await screen.findByTestId('milestone-row-11')
    fireEvent.click(await within(refreshedClosedRow).findByRole('button', { name: /delete/i }))
    const alertDialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(alertDialog).getByRole('button', { name: /delete/i }))

    await waitFor(() => {
      expect(deleteMilestone).toHaveBeenCalledWith(11)
    })
  })
})
