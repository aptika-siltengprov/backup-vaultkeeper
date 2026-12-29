import { fetchProjectHubSummaries } from '@/features/project-hub'
import { fetchProjectMilestones } from '@/features/tasks'
import { fetchProject } from '@/services/fetch-project'
import { fetchProjectTasks } from '@/services/fetch-tasks'
import type { ProjectDetails, TaskRecord } from '@/types'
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
        data: { user: { name: 'Operator', email: 'op@mail.local' } },
        isPending: false,
      }),
    }) as unknown as Partial<typeof import('@/lib/auth-client')>,
)

function makeProject(overrides: Partial<ProjectDetails> = {}): ProjectDetails {
  const id = overrides.id ?? 1
  return {
    id,
    name: `Project ${id}`,
    key: id === 1 ? 'TM' : 'PX',
    emoji: '📦',
    overviewMarkdown: '',
    taskSeq: 30,
    archivedAt: null,
    createdAt: '2026-11-12T00:00:00.000Z',
    updatedAt: '2026-11-12T00:00:00.000Z',
    activeTaskCount: 24,
    archivedTaskCount: 0,
    ...overrides,
  }
}

function makeTask(overrides: Partial<TaskRecord> & { id: number; taskNumber: number }): TaskRecord {
  const projectId = overrides.projectId ?? 1
  const key = projectId === 1 ? 'TM' : 'PX'
  return {
    projectId,
    taskKey: `${key}-${overrides.taskNumber}`,
    title: `Task ${overrides.taskNumber}`,
    descriptionMarkdown: '',
    status: 'backlog',
    priority: 'none',
    type: 'feature',
    dueDate: null,
    milestoneId: null,
    link: '',
    position: 0,
    archivedAt: null,
    createdAt: '2026-11-12T00:00:00.000Z',
    updatedAt: '2026-11-12T00:00:00.000Z',
    labels: [],
    milestone: null,
    subtaskCounts: { completed: 0, total: 0 },
    commentCount: 0,
    ...overrides,
  }
}

function makeColumnTasks(
  count: number,
  status: TaskRecord['status'],
  projectId = 1,
  startId = 1,
): TaskRecord[] {
  return Array.from({ length: count }, (_, idx) =>
    makeTask({
      id: startId + idx,
      taskNumber: startId + idx,
      projectId,
      title: `${status} task ${idx + 1}`,
      status,
      position: idx,
    }),
  )
}

function renderBoardApp(initialRoute = '/projects/1?tab=board') {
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
    staticData: projectRouteConfig.options.staticData,
    loader: async ({ params }: { params: { projectId: string } }) => ({
      projectPromise: fetchProject(Number(params.projectId)),
      tasksPromise: fetchProjectTasks(Number(params.projectId)),
      milestonesPromise: fetchProjectMilestones(Number(params.projectId)).catch(() => []),
      summariesPromise: fetchProjectHubSummaries().catch(() => []),
    }),
    component: projectRouteConfig.options.component,
    errorComponent: projectRouteConfig.options.errorComponent,
  })

  const routeTree = rootRoute.addChildren([authRoute.addChildren([projectRoute])])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialRoute] }),
  })
  return { router, ...render(<RouterProvider router={router} />) }
}

describe('Project Board Column Limit', () => {
  let projectsStore: Map<number, ProjectDetails>
  let tasksByProject: Map<number, TaskRecord[]>

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    mockGetSession.mockResolvedValue({
      data: { session: { id: 'sess-1' }, user: { name: 'Operator', email: 'op@mail.local' } },
    })
    projectsStore = new Map([[1, makeProject({ id: 1, key: 'TM', name: 'Task Manager' })]])
    tasksByProject = new Map([[1, makeColumnTasks(24, 'backlog', 1, 1)]])

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString()
        const method = init?.method ?? 'GET'
        if (url === '/api/project-hub/summaries') {
          return new Response(JSON.stringify({ projects: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        const projectMatch = url.match(/^\/api\/projects\/(\d+)$/)
        if (projectMatch && method === 'GET') {
          const project = projectsStore.get(Number(projectMatch[1]))
          if (!project)
            return new Response(JSON.stringify({ message: 'Not found' }), { status: 404 })
          return new Response(JSON.stringify(project), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        const tasksMatch = url.match(/^\/api\/projects\/(\d+)\/tasks$/)
        if (tasksMatch && method === 'GET') {
          const tasks = tasksByProject.get(Number(tasksMatch[1])) ?? []
          return new Response(JSON.stringify(tasks.filter((t) => t.archivedAt === null)), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (tasksMatch && method === 'POST') {
          const projectId = Number(tasksMatch[1])
          const body = JSON.parse(init?.body as string) as {
            title: string
            status?: TaskRecord['status']
          }
          const list = tasksByProject.get(projectId) ?? []
          const status = body.status ?? 'todo'
          const colTasks = list.filter((t) => t.status === status && t.archivedAt === null)
          const nextPos = colTasks.length > 0 ? Math.max(...colTasks.map((t) => t.position)) + 1 : 0
          const nextId = list.length + 1
          const created = makeTask({
            id: nextId,
            taskNumber: nextId,
            projectId,
            title: body.title,
            status,
            position: nextPos,
          })
          list.push(created)
          tasksByProject.set(projectId, list)
          return new Response(JSON.stringify(created), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        return new Response(JSON.stringify({ message: 'Not found' }), { status: 404 })
      }),
    )
  })

  it('caps columns at 10 cards by default, keeps total count in header, and expands/collapses incrementally', async () => {
    renderBoardApp()
    const backlogCol = await screen.findByTestId('board-column-backlog')

    expect(within(backlogCol).getByText('24')).toBeInTheDocument()
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(10)
    expect(within(backlogCol).queryByRole('button', { name: 'Show less' })).not.toBeInTheDocument()

    fireEvent.click(within(backlogCol).getByRole('button', { name: 'Show 10 more (14 remaining)' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(20)
    expect(within(backlogCol).getByRole('button', { name: 'Show less' })).toBeInTheDocument()

    fireEvent.click(within(backlogCol).getByRole('button', { name: 'Show 4 more (4 remaining)' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(24)
    expect(
      within(backlogCol).queryByRole('button', { name: /Show \d+ more/ }),
    ).not.toBeInTheDocument()

    fireEvent.click(within(backlogCol).getByRole('button', { name: 'Show less' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(10)
    expect(
      within(backlogCol).getByRole('button', { name: 'Show 10 more (14 remaining)' }),
    ).toBeInTheDocument()
    expect(within(backlogCol).queryByRole('button', { name: 'Show less' })).not.toBeInTheDocument()
  })

  it('expands only the clicked column and leaves other truncated columns capped', async () => {
    tasksByProject.set(1, [
      ...makeColumnTasks(15, 'backlog', 1, 1),
      ...makeColumnTasks(15, 'todo', 1, 100),
    ])
    renderBoardApp()

    const backlogCol = await screen.findByTestId('board-column-backlog')
    const todoCol = screen.getByTestId('board-column-todo')
    fireEvent.click(within(backlogCol).getByRole('button', { name: 'Show 5 more (5 remaining)' }))

    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(15)
    expect(within(todoCol).getAllByTestId(/^task-card-/)).toHaveLength(10)
  })

  it('switches Per column selector (10, 20, 50, All), resets expansions, and persists in localStorage', async () => {
    const firstRender = renderBoardApp()
    const backlogCol = await screen.findByTestId('board-column-backlog')
    const limitGroup = screen.getByRole('group', { name: 'Per column' })

    fireEvent.click(within(backlogCol).getByRole('button', { name: 'Show 10 more (14 remaining)' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(20)

    fireEvent.click(within(limitGroup).getByRole('button', { name: '20' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(20)
    expect(
      within(backlogCol).getByRole('button', { name: 'Show 4 more (4 remaining)' }),
    ).toBeInTheDocument()
    expect(within(backlogCol).queryByRole('button', { name: 'Show less' })).not.toBeInTheDocument()
    expect(localStorage.getItem('project-board:column-limit')).toBe('20')

    fireEvent.click(within(limitGroup).getByRole('button', { name: '50' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(24)
    expect(
      within(backlogCol).queryByRole('button', { name: /Show \d+ more/ }),
    ).not.toBeInTheDocument()
    expect(within(backlogCol).queryByRole('button', { name: 'Show less' })).not.toBeInTheDocument()
    expect(localStorage.getItem('project-board:column-limit')).toBe('50')

    fireEvent.click(within(limitGroup).getByRole('button', { name: 'All' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(24)
    expect(localStorage.getItem('project-board:column-limit')).toBe('all')

    fireEvent.click(within(limitGroup).getByRole('button', { name: '10' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(10)

    fireEvent.click(within(limitGroup).getByRole('button', { name: '20' }))
    firstRender.unmount()

    renderBoardApp()
    const remountedBacklog = await screen.findByTestId('board-column-backlog')
    expect(within(remountedBacklog).getAllByTestId(/^task-card-/)).toHaveLength(20)
    expect(
      within(remountedBacklog).getByRole('button', { name: 'Show 4 more (4 remaining)' }),
    ).toBeInTheDocument()
  })

  it('shows all 50 cards when 50 is selected on a 55-task column and persists 50', async () => {
    tasksByProject.set(1, makeColumnTasks(55, 'backlog', 1, 1))
    renderBoardApp()
    const backlogCol = await screen.findByTestId('board-column-backlog')
    const limitGroup = screen.getByRole('group', { name: 'Per column' })

    fireEvent.click(within(limitGroup).getByRole('button', { name: '50' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(50)
    expect(
      within(backlogCol).getByRole('button', { name: 'Show 5 more (5 remaining)' }),
    ).toBeInTheDocument()
    expect(localStorage.getItem('project-board:column-limit')).toBe('50')
  })

  it('falls back to 10 when localStorage has an invalid value or throws', async () => {
    localStorage.setItem('project-board:column-limit', '999')
    const firstRender = renderBoardApp()
    const backlogCol = await screen.findByTestId('board-column-backlog')
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(10)
    firstRender.unmount()

    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage disabled')
    })
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage disabled')
    })
    try {
      renderBoardApp()
      const col = await screen.findByTestId('board-column-backlog')
      expect(within(col).getAllByTestId(/^task-card-/)).toHaveLength(10)
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Per column' })).getByRole('button', {
          name: '20',
        }),
      )
      expect(within(col).getAllByTestId(/^task-card-/)).toHaveLength(20)
    } finally {
      getItemSpy.mockRestore()
      setItemSpy.mockRestore()
    }
  })

  it('resets temporary column expansions when switching to a different projectId', async () => {
    projectsStore.set(2, makeProject({ id: 2, key: 'PX', name: 'Project Two' }))
    tasksByProject.set(2, makeColumnTasks(16, 'backlog', 2, 200))

    const { router } = renderBoardApp()
    const backlogCol = await screen.findByTestId('board-column-backlog')
    fireEvent.click(within(backlogCol).getByRole('button', { name: 'Show 10 more (14 remaining)' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(20)

    await router.navigate({
      to: '/projects/$projectId',
      params: { projectId: '2' },
      search: { tab: 'board' },
    })
    await screen.findByText('PX-201')
    const project2Backlog = screen.getByTestId('board-column-backlog')
    expect(within(project2Backlog).getAllByTestId(/^task-card-/)).toHaveLength(10)
    expect(
      within(project2Backlog).getByRole('button', { name: 'Show 6 more (6 remaining)' }),
    ).toBeInTheDocument()
  })

  it('keeps + Add task below Show more and auto-expands a truncated column on quick-add', async () => {
    tasksByProject.set(1, makeColumnTasks(12, 'backlog', 1, 1))
    renderBoardApp()

    const backlogCol = await screen.findByTestId('board-column-backlog')
    const showMoreBtn = within(backlogCol).getByRole('button', {
      name: 'Show 2 more (2 remaining)',
    })
    const quickAddInput = within(backlogCol).getByLabelText('Add task to Backlog')
    expect(
      showMoreBtn.compareDocumentPosition(quickAddInput) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    fireEvent.change(quickAddInput, { target: { value: 'Urgent newly added task' } })
    fireEvent.submit(quickAddInput.closest('form')!)

    await waitFor(() => {
      expect(within(backlogCol).getByText('Urgent newly added task')).toBeInTheDocument()
    })
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(13)
    expect(within(backlogCol).getByRole('button', { name: 'Show less' })).toBeInTheDocument()
    expect(
      within(backlogCol).queryByRole('button', { name: /Show \d+ more/ }),
    ).not.toBeInTheDocument()
  })

  it('supports Per column selector and Show more / Show less on archived projects without quick-add', async () => {
    projectsStore.set(
      1,
      makeProject({
        id: 1,
        key: 'TM',
        name: 'Archived Project',
        archivedAt: '2026-11-12T00:00:00.000Z',
      }),
    )
    tasksByProject.set(1, makeColumnTasks(14, 'backlog', 1, 1))
    renderBoardApp()

    const backlogCol = await screen.findByTestId('board-column-backlog')
    expect(screen.getByRole('group', { name: 'Per column' })).toBeInTheDocument()
    expect(within(backlogCol).queryByLabelText('Add task to Backlog')).not.toBeInTheDocument()
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(10)

    fireEvent.click(within(backlogCol).getByRole('button', { name: 'Show 4 more (4 remaining)' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(14)
    expect(within(backlogCol).getByRole('button', { name: 'Show less' })).toBeInTheDocument()
  })
})
