import { fetchMyFocus } from '@/services/fetch-my-focus'
import { fetchProjects } from '@/services/fetch-projects'
import { updateTask } from '@/features/tasks/api/tasks-api'
import type { MyFocusResponse, TaskWithProjectRecord } from '@/types'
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
import { Route as authLayoutRoute, RootLayout } from '../_auth'
import { Route as myFocusRouteConfig } from './my-focus'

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

vi.mock('@/services/fetch-projects', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/fetch-projects')>()
  return {
    ...actual,
    fetchProjects: vi.fn(),
  }
})

vi.mock('@/services/fetch-my-focus', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/fetch-my-focus')>()
  return {
    ...actual,
    fetchMyFocus: vi.fn(),
  }
})

vi.mock('@/features/tasks/api/tasks-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/tasks/api/tasks-api')>()
  return {
    ...actual,
    updateTask: vi.fn(),
  }
})

function makeTask(overrides: Partial<TaskWithProjectRecord> = {}): TaskWithProjectRecord {
  return {
    id: 1,
    projectId: 10,
    taskNumber: 1,
    taskKey: 'APP-1',
    title: 'Default Task',
    descriptionMarkdown: '',
    status: 'todo',
    priority: 'medium',
    type: 'feature',
    dueDate: null,
    milestoneId: null,
    link: '',
    position: 0,
    archivedAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    labels: [],
    milestone: null,
    subtaskCounts: { completed: 0, total: 0 },
    commentCount: 0,
    project: {
      id: 10,
      name: 'App Core',
      key: 'APP',
      emoji: '🚀',
      archivedAt: null,
    },
    ...overrides,
  }
}

const overdueTask = makeTask({
  id: 101,
  projectId: 10,
  taskNumber: 1,
  taskKey: 'APP-1',
  title: 'Fix expired cert',
  status: 'todo',
  priority: 'high',
  dueDate: '2026-11-10',
  labels: [{ id: 1, name: 'urgent', color: 'red' }],
  project: { id: 10, name: 'App Core', key: 'APP', emoji: '🚀', archivedAt: null },
})

const inProgressTask = makeTask({
  id: 102,
  projectId: 20,
  taskNumber: 4,
  taskKey: 'OPS-4',
  title: 'Verify backup restore',
  status: 'testing',
  priority: 'medium',
  dueDate: '2026-11-15',
  labels: [{ id: 2, name: 'infra', color: 'blue' }],
  project: { id: 20, name: 'Ops Hub', key: 'OPS', emoji: '🛠️', archivedAt: null },
})

const dueSoonTask = makeTask({
  id: 103,
  projectId: 10,
  taskNumber: 7,
  taskKey: 'APP-7',
  title: 'Write release notes',
  status: 'backlog',
  priority: 'low',
  dueDate: '2026-11-16',
  labels: [],
  project: { id: 10, name: 'App Core', key: 'APP', emoji: '🚀', archivedAt: null },
})

function renderMyFocusApp(initialRoute = '/my-focus') {
  const rootRoute = createRootRoute({ component: Outlet })

  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    component: RootLayout,
  })

  const myFocusRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/my-focus',
    loader: async () => ({
      myFocusPromise: fetchMyFocus(),
    }),
    component: myFocusRouteConfig.options.component,
    errorComponent: myFocusRouteConfig.options.errorComponent,
  })

  const projectRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/projects/$projectId',
    component: function ProjectTargetPage() {
      const { projectId } = projectRoute.useParams()
      const search = projectRoute.useSearch() as { task?: string }
      return (
        <div data-testid="project-target-page">
          Project {projectId} Task {search.task ?? ''}
        </div>
      )
    },
  })

  const routeTree = rootRoute.addChildren([authRoute.addChildren([myFocusRoute, projectRoute])])
  const history = createMemoryHistory({ initialEntries: [initialRoute] })
  const router = createRouter({ routeTree, history })

  return { router, ...render(<RouterProvider router={router} />) }
}

describe('/my-focus page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSession.mockResolvedValue({
      data: { session: { id: 'sess-1' }, user: { name: 'Operator' } },
    })
    vi.mocked(fetchProjects).mockResolvedValue([])
  })

  it('renders Overdue, In progress, and Due in the next 7 days sections with task details', async () => {
    const response: MyFocusResponse = {
      today: '2026-11-12',
      overdue: [overdueTask],
      inProgress: [inProgressTask],
      dueNext7Days: [dueSoonTask],
    }
    vi.mocked(fetchMyFocus).mockResolvedValue(response)

    renderMyFocusApp()

    expect(
      await screen.findByRole('heading', { name: /overdue/i }, { timeout: 5000 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /in progress/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /due in the next 7 days/i })).toBeInTheDocument()
    expect(fetchMyFocus).toHaveBeenCalled()

    const overdueSection = screen.getByTestId('my-focus-section-overdue')
    expect(within(overdueSection).getByText('APP-1')).toBeInTheDocument()
    expect(within(overdueSection).getByText('Fix expired cert')).toBeInTheDocument()
    expect(within(overdueSection).getByText('🚀')).toBeInTheDocument()
    expect(within(overdueSection).getByText('App Core')).toBeInTheDocument()
    expect(within(overdueSection).getByLabelText('Priority: High')).toBeInTheDocument()
    expect(within(overdueSection).getByText('urgent')).toBeInTheDocument()
    const overdueDate = within(overdueSection).getByTestId('due-date-APP-1')
    expect(overdueDate).toHaveClass('text-red-600')
    expect(within(overdueSection).getByLabelText('Status for APP-1')).toHaveValue('todo')

    const inProgressSection = screen.getByTestId('my-focus-section-in-progress')
    expect(within(inProgressSection).getByText('OPS-4')).toBeInTheDocument()
    expect(within(inProgressSection).getByText('Verify backup restore')).toBeInTheDocument()
    expect(within(inProgressSection).getByText('🛠️')).toBeInTheDocument()
    expect(within(inProgressSection).getByText('Ops Hub')).toBeInTheDocument()
    expect(within(inProgressSection).getByLabelText('Status for OPS-4')).toHaveValue('testing')

    const dueSoonSection = screen.getByTestId('my-focus-section-due-next-7-days')
    expect(within(dueSoonSection).getByText('APP-7')).toBeInTheDocument()
    expect(within(dueSoonSection).getByText('Write release notes')).toBeInTheDocument()
  })

  it('renders empty states when sections have no tasks', async () => {
    vi.mocked(fetchMyFocus).mockResolvedValue({
      today: '2026-11-12',
      overdue: [],
      inProgress: [],
      dueNext7Days: [],
    })

    renderMyFocusApp()

    const overdueSection = await screen.findByTestId(
      'my-focus-section-overdue',
      {},
      { timeout: 5000 },
    )
    const inProgressSection = screen.getByTestId('my-focus-section-in-progress')
    const dueSoonSection = screen.getByTestId('my-focus-section-due-next-7-days')

    expect(within(overdueSection).getByText(/no overdue tasks/i)).toBeInTheDocument()
    expect(within(inProgressSection).getByText(/no tasks in progress/i)).toBeInTheDocument()
    expect(within(dueSoonSection).getByText(/no tasks due in the next 7 days/i)).toBeInTheDocument()
  })

  it('updates task status inline and refreshes My Focus sections', async () => {
    vi.mocked(fetchMyFocus)
      .mockResolvedValueOnce({
        today: '2026-11-12',
        overdue: [overdueTask],
        inProgress: [inProgressTask],
        dueNext7Days: [],
      })
      .mockResolvedValueOnce({
        today: '2026-11-12',
        overdue: [overdueTask],
        inProgress: [],
        dueNext7Days: [],
      })

    vi.mocked(updateTask).mockResolvedValue({
      success: true,
      data: { ...inProgressTask, status: 'done' },
    })

    renderMyFocusApp()

    const statusSelect = await screen.findByLabelText('Status for OPS-4', {}, { timeout: 5000 })
    fireEvent.change(statusSelect, { target: { value: 'done' } })

    await waitFor(() => {
      expect(updateTask).toHaveBeenCalledWith(102, { status: 'done' })
    })

    await waitFor(() => {
      expect(screen.queryByText('Verify backup restore')).not.toBeInTheDocument()
    })
    expect(fetchMyFocus).toHaveBeenCalledTimes(2)
  })

  it('navigates to /projects/$projectId?task=KEY-number when clicking a task or its project link', async () => {
    vi.mocked(fetchMyFocus).mockResolvedValue({
      today: '2026-11-12',
      overdue: [overdueTask],
      inProgress: [inProgressTask],
      dueNext7Days: [],
    })

    const { router } = renderMyFocusApp()

    const taskLink = await screen.findByRole(
      'link',
      { name: /fix expired cert/i },
      { timeout: 5000 },
    )
    fireEvent.click(taskLink)

    expect(await screen.findByTestId('project-target-page')).toHaveTextContent(
      'Project 10 Task APP-1',
    )
    expect(router.state.location.pathname).toBe('/projects/10')
    expect(router.state.location.search).toEqual({ task: 'APP-1' })
  })

  it('navigates to /projects/$projectId?task=KEY-number when clicking the project badge link', async () => {
    vi.mocked(fetchMyFocus).mockResolvedValue({
      today: '2026-11-12',
      overdue: [],
      inProgress: [inProgressTask],
      dueNext7Days: [],
    })

    const { router } = renderMyFocusApp()

    const projectLink = await screen.findByRole('link', { name: /ops hub/i }, { timeout: 5000 })
    fireEvent.click(projectLink)

    expect(await screen.findByTestId('project-target-page')).toHaveTextContent(
      'Project 20 Task OPS-4',
    )
    expect(router.state.location.pathname).toBe('/projects/20')
    expect(router.state.location.search).toEqual({ task: 'OPS-4' })
  })
})
