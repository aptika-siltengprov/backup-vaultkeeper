import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CalendarPage } from '@/features/tasks'
import type { CalendarResponse, Project, TaskWithProjectRecord } from '@/features/tasks'
import * as tasksApi from '@/features/tasks/api'

vi.mock('@/features/tasks/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/tasks/api')>()
  return {
    ...actual,
    fetchCalendar: vi.fn(),
    fetchProjects: vi.fn(),
    fetchTask: vi.fn(),
    fetchTaskLabels: vi.fn(),
    fetchMilestones: vi.fn(),
    createTask: vi.fn(),
    updateTask: vi.fn(),
  }
})

function makeTask(overrides: Partial<TaskWithProjectRecord> = {}): TaskWithProjectRecord {
  return {
    id: 1,
    projectId: 10,
    taskNumber: 1,
    taskKey: 'ALP-1',
    title: 'Design calendar grid',
    descriptionMarkdown: '',
    status: 'todo',
    priority: 'high',
    type: 'feature',
    dueDate: '2026-11-16',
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
    project: { id: 10, name: 'Alpha', key: 'ALP', emoji: '🚀', archivedAt: null },
    ...overrides,
  }
}

const mockProjects: Project[] = [
  {
    id: 10,
    name: 'Alpha',
    key: 'ALP',
    emoji: '🚀',
    overviewMarkdown: '',
    taskSeq: 2,
    archivedAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
]

const mockCalendarData: CalendarResponse = {
  tasks: [
    makeTask({ id: 1, taskKey: 'ALP-1', title: 'Design calendar grid', dueDate: '2026-11-16' }),
    makeTask({ id: 2, taskKey: 'ALP-2', title: 'Write tests', dueDate: '2026-11-16' }),
    makeTask({ id: 3, taskKey: 'ALP-3', title: 'Ship feature', dueDate: '2026-11-16' }),
    makeTask({ id: 4, taskKey: 'ALP-4', title: 'Overflow task', dueDate: '2026-11-16' }),
  ],
  milestones: [
    {
      id: 50,
      projectId: 10,
      name: 'v1.0 Launch',
      targetDate: '2026-11-20',
      state: 'open',
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
      project: { id: 10, name: 'Alpha', key: 'ALP', emoji: '🚀' },
    },
  ],
}

function renderCalendarRoute(initialData: CalendarResponse = mockCalendarData) {
  const rootRoute = createRootRoute()
  const calendarRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/calendar',
    component: () => (
      <CalendarPage
        initialCalendarPromise={Promise.resolve(initialData)}
        initialAnchorDate={new Date(2026, 10, 16)}
      />
    ),
  })
  const milestonesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/$projectId',
    component: () => <div>Project Milestones Page</div>,
  })

  const routeTree = rootRoute.addChildren([calendarRoute, milestonesRoute])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/calendar'] }),
  })

  return {
    router,
    ...render(<RouterProvider router={router} />),
  }
}

describe('/calendar page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(tasksApi.fetchProjects).mockResolvedValue(mockProjects)
    vi.mocked(tasksApi.fetchCalendar).mockResolvedValue(mockCalendarData)
    vi.mocked(tasksApi.fetchTaskLabels).mockResolvedValue([])
  })

  it('renders month view with tasks, milestones, and +N more overflow popover', async () => {
    renderCalendarRoute()

    expect(await screen.findByText('November 2026')).toBeInTheDocument()
    expect(screen.getByText('Design calendar grid')).toBeInTheDocument()
    expect(screen.getByText('v1.0 Launch')).toBeInTheDocument()

    const moreBtn = screen.getByRole('button', { name: '+1 more' })
    fireEvent.click(moreBtn)
    expect(await screen.findByText('Overflow task')).toBeInTheDocument()
  })

  it('switches to week view and navigates between periods', async () => {
    renderCalendarRoute()

    await screen.findByText('November 2026')
    fireEvent.click(screen.getByRole('button', { name: 'Week' }))

    await waitFor(() => {
      expect(tasksApi.fetchCalendar).toHaveBeenCalledWith(
        expect.objectContaining({ from: '2026-11-16', to: '2026-11-22' }),
      )
    })

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => {
      expect(tasksApi.fetchCalendar).toHaveBeenCalledWith(
        expect.objectContaining({ from: '2026-11-23', to: '2026-11-29' }),
      )
    })
  })

  it('toggles Show completed and re-fetches with includeDone=true', async () => {
    renderCalendarRoute()

    await screen.findByText('November 2026')
    fireEvent.click(screen.getByRole('checkbox', { name: /show completed/i }))

    await waitFor(() => {
      expect(tasksApi.fetchCalendar).toHaveBeenCalledWith(
        expect.objectContaining({ includeDone: true }),
      )
    })
  })

  it('opens quick-create dialog from day cell and submits createTask with prefilled dueDate', async () => {
    vi.mocked(tasksApi.createTask).mockResolvedValue(
      makeTask({ id: 99, taskKey: 'ALP-99', title: 'Quick task', dueDate: '2026-11-18' }) as never,
    )

    renderCalendarRoute()
    await screen.findByText('November 2026')

    fireEvent.click(screen.getByRole('button', { name: 'Add task on 2026-11-18' }))
    expect(await screen.findByText('Schedule a task for 2026-11-18')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Quick task' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))

    await waitFor(() => {
      expect(tasksApi.createTask).toHaveBeenCalledWith(
        10,
        expect.objectContaining({
          title: 'Quick task',
          dueDate: '2026-11-18',
        }),
      )
    })
  })

  it('navigates to project milestones when clicking a milestone banner', async () => {
    renderCalendarRoute()

    await screen.findByText('v1.0 Launch')
    fireEvent.click(screen.getByRole('link', { name: /v1\.0 Launch/i }))

    expect(await screen.findByText('Project Milestones Page')).toBeInTheDocument()
  })
})
