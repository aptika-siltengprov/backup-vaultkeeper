import { fetchAllTasks, fetchTask, updateTask } from '@/features/tasks/api/tasks-api'
import { fetchProjectHubSummaries } from '@/features/project-hub'
import type { TaskDetailRecord, TaskWithProjectRecord } from '@/features/tasks/types/task'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Route as authLayoutRoute, RootLayout } from '../_auth'
import { Route as tasksRouteConfig } from './tasks'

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

vi.mock('@/features/project-hub', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/project-hub')>()
  return {
    ...actual,
    fetchProjectHubSummaries: vi.fn(),
  }
})

vi.mock('@/features/tasks/api/tasks-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/tasks/api/tasks-api')>()
  return {
    ...actual,
    fetchAllTasks: vi.fn(),
    fetchTask: vi.fn(),
    updateTask: vi.fn(),
  }
})

function makeTask(overrides: Partial<TaskWithProjectRecord> = {}): TaskWithProjectRecord {
  return {
    id: 1,
    projectId: 10,
    taskNumber: 1,
    taskKey: 'ALP-1',
    title: 'Sample task',
    descriptionMarkdown: '',
    status: 'todo',
    priority: 'medium',
    type: 'feature',
    dueDate: '2026-12-14',
    milestoneId: null,
    link: '',
    position: 0,
    archivedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    labels: [],
    milestone: null,
    subtaskCounts: { completed: 0, total: 0 },
    commentCount: 0,
    project: {
      id: 10,
      name: 'Alpha',
      key: 'ALP',
      emoji: '🚀',
      archivedAt: null,
    },
    ...overrides,
  }
}

const sampleTasks: TaskWithProjectRecord[] = [
  makeTask({
    id: 1,
    taskKey: 'ALP-1',
    title: 'Overdue open task',
    status: 'todo',
    priority: 'high',
    type: 'bug',
    dueDate: '2026-12-10',
    labels: [{ id: 1, name: 'Backend', color: 'blue' }],
    subtaskCounts: { completed: 1, total: 3 },
  }),
  makeTask({
    id: 2,
    taskKey: 'ALP-2',
    title: 'Completed task today',
    status: 'done',
    priority: 'low',
    type: 'chore',
    dueDate: '2026-12-14',
  }),
  makeTask({
    id: 3,
    projectId: 20,
    taskKey: 'BET-1',
    title: 'Undated beta task',
    status: 'in_progress',
    priority: 'medium',
    type: 'feature',
    dueDate: null,
    project: { id: 20, name: 'Beta', key: 'BET', emoji: '🧪', archivedAt: null },
  }),
]

function renderTasksRoute() {
  const rootRoute = createRootRoute({ component: Outlet })
  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    component: RootLayout,
  })
  const tasksRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/tasks',
    staticData: tasksRouteConfig.options.staticData,
    loader: async () => ({
      tasksPromise: fetchAllTasks(),
    }),
    component: tasksRouteConfig.options.component,
    errorComponent: tasksRouteConfig.options.errorComponent,
  })

  const routeTree = rootRoute.addChildren([authRoute.addChildren([tasksRoute])])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/tasks'] }),
  })

  return render(<RouterProvider router={router} />)
}

describe('/tasks route (All Tasks)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 11, 14, 10, 0, 0))
    mockGetSession.mockResolvedValue({
      data: { session: { id: 'sess-1' }, user: { name: 'Operator' } },
      error: null,
    })
    vi.mocked(fetchProjectHubSummaries).mockResolvedValue([])
    vi.mocked(fetchAllTasks).mockResolvedValue(sampleTasks)
    vi.mocked(updateTask).mockResolvedValue({ success: true, data: sampleTasks[0] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders full-month strip, all active tasks including done and undated, and no + New Task button', async () => {
    renderTasksRoute()

    expect(await screen.findByText('Overdue open task')).toBeInTheDocument()
    expect(screen.getByText('Completed task today')).toBeInTheDocument()
    expect(screen.getByText('Undated beta task')).toBeInTheDocument()
    expect(screen.getByText('1/3')).toBeInTheDocument()

    // No + New Task button in header
    expect(screen.queryByRole('button', { name: /new task/i })).not.toBeInTheDocument()

    // December 2026 has 31 days
    const strip = await screen.findByRole('region', { name: /monthly task due-date strip/i })
    expect(within(strip).getByText('December 2026')).toBeInTheDocument()
    expect(within(strip).getAllByTestId(/^month-strip-day-/)).toHaveLength(31)

    const dec10 = within(strip).getByTestId('month-strip-day-2026-12-10')
    expect(dec10).toHaveAttribute('data-overdue', 'true')
    expect(within(dec10).getByText('1')).toBeInTheDocument()

    const dec14 = within(strip).getByTestId('month-strip-day-2026-12-14')
    expect(dec14).toHaveAttribute('data-today', 'true')

    const dec12 = within(strip).getByTestId('month-strip-day-2026-12-12')
    expect(dec12).toHaveAttribute('data-weekend', 'true')
    expect(within(dec12).getByText('0')).toBeInTheDocument()
  })

  it('navigates between months and back to Today', async () => {
    renderTasksRoute()
    await screen.findByText('Overdue open task')

    const strip = await screen.findByRole('region', { name: /monthly task due-date strip/i })
    fireEvent.click(within(strip).getByRole('button', { name: /previous month/i }))
    expect(within(strip).getByText('November 2026')).toBeInTheDocument()
    expect(within(strip).getAllByTestId(/^month-strip-day-/)).toHaveLength(30)

    fireEvent.click(within(strip).getByRole('button', { name: /^today$/i }))
    expect(within(strip).getByText('December 2026')).toBeInTheDocument()
  })

  it('filters table on day click while keeping other days counts visible, and clears on second click', async () => {
    renderTasksRoute()
    await screen.findByText('Overdue open task')

    const strip = await screen.findByRole('region', { name: /monthly task due-date strip/i })
    const dec10 = within(strip).getByTestId('month-strip-day-2026-12-10')
    const dec14 = within(strip).getByTestId('month-strip-day-2026-12-14')

    fireEvent.click(dec10)
    expect(dec10).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Overdue open task')).toBeInTheDocument()
    expect(screen.queryByText('Completed task today')).not.toBeInTheDocument()
    expect(screen.queryByText('Undated beta task')).not.toBeInTheDocument()

    // Dec 14 still shows count 1 in strip
    expect(within(dec14).getByText('1')).toBeInTheDocument()

    // Clicking again clears the date filter
    fireEvent.click(dec10)
    expect(dec10).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Completed task today')).toBeInTheDocument()
    expect(screen.getByText('Undated beta task')).toBeInTheDocument()
  })

  it('updates month strip counts when non-date filters are applied and supports No due date mode', async () => {
    renderTasksRoute()
    await screen.findByText('Overdue open task')

    const strip = await screen.findByRole('region', { name: /monthly task due-date strip/i })
    const dec10 = within(strip).getByTestId('month-strip-day-2026-12-10')
    const dec14 = within(strip).getByTestId('month-strip-day-2026-12-14')

    // Filter by search "Completed"
    fireEvent.click(screen.getByRole('combobox', { name: /search tasks/i }))
    const searchInput = await screen.findByPlaceholderText(/search by title or key/i)
    fireEvent.change(searchInput, { target: { value: 'Completed' } })

    await waitFor(() => {
      expect(screen.queryByText('Overdue open task')).not.toBeInTheDocument()
      expect(within(dec10).getByText('0')).toBeInTheDocument()
      expect(within(dec14).getByText('1')).toBeInTheDocument()
    })

    // Clear filters
    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }))
    expect(await screen.findByText('Overdue open task')).toBeInTheDocument()

    // Select a day, then switch Due date mode to No due date
    fireEvent.click(dec10)
    expect(dec10).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('combobox', { name: /due date/i }))
    fireEvent.click(await screen.findByText('No due date'))

    expect(dec10).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Undated beta task')).toBeInTheDocument()
    expect(screen.queryByText('Overdue open task')).not.toBeInTheDocument()
  })

  it('opens TaskDetailSheet on row click', async () => {
    const detail: TaskDetailRecord = {
      ...sampleTasks[0],
      subtasks: [],
      comments: [],
    }
    vi.mocked(fetchTask).mockResolvedValue(detail)

    renderTasksRoute()
    const rowTitle = await screen.findByText('Overdue open task')
    fireEvent.click(rowTitle)

    await waitFor(() => {
      expect(fetchTask).toHaveBeenCalledWith('ALP-1', expect.any(AbortSignal))
    })
  })

  it('refreshes list and month strip counts when a task is updated', async () => {
    vi.mocked(fetchAllTasks)
      .mockResolvedValueOnce(sampleTasks)
      .mockResolvedValueOnce([
        { ...sampleTasks[0], status: 'done' },
        sampleTasks[1],
        sampleTasks[2],
      ])

    renderTasksRoute()
    const statusSelect = await screen.findByLabelText('Status for ALP-1')
    fireEvent.change(statusSelect, { target: { value: 'done' } })

    await waitFor(() => {
      expect(updateTask).toHaveBeenCalledWith(1, { status: 'done' })
      expect(fetchAllTasks).toHaveBeenCalledTimes(2)
    })

    const strip = await screen.findByRole('region', { name: /monthly task due-date strip/i })
    await waitFor(() => {
      expect(within(strip).getByTestId('month-strip-day-2026-12-10')).not.toHaveAttribute(
        'data-overdue',
        'true',
      )
    })
  })

  it('renders error state when loading fails', async () => {
    vi.mocked(fetchAllTasks).mockRejectedValueOnce(new Error('Network error'))

    renderTasksRoute()
    expect(await screen.findByText(/failed to load all tasks/i)).toBeInTheDocument()
  })
})
