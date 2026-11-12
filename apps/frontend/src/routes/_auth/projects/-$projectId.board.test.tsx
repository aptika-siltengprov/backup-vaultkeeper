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

const activeProject: ProjectDetails = {
  id: 1,
  name: 'Task Manager',
  key: 'TM',
  emoji: '📦',
  overviewMarkdown: '',
  taskSeq: 3,
  archivedAt: null,
  createdAt: '2026-11-12T00:00:00.000Z',
  updatedAt: '2026-11-12T00:00:00.000Z',
  activeTaskCount: 3,
  archivedTaskCount: 0,
}

function makeTask(overrides: Partial<TaskRecord> & { id: number; taskNumber: number }): TaskRecord {
  return {
    projectId: 1,
    taskKey: `TM-${overrides.taskNumber}`,
    title: `Task ${overrides.taskNumber}`,
    descriptionMarkdown: '',
    status: 'todo',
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
    ...overrides,
  }
}

function renderBoardApp(initialRoute = '/projects/1') {
  const rootRoute = createRootRoute({ component: Outlet })

  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    component: RootLayout,
  })

  const indexRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/',
    component: () => <div>Home Page</div>,
  })

  const myFocusRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/my-focus',
    component: () => <div>My Focus Page</div>,
  })

  const archivedRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/archived',
    component: () => <div>Archived Page</div>,
  })

  const projectRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/projects/$projectId',
    validateSearch: projectRouteConfig.options.validateSearch,
    staticData: projectRouteConfig.options.staticData,
    loader: async ({ params }: { params: { projectId: string } }) => ({
      projectPromise: fetchProject(Number(params.projectId)),
      tasksPromise: fetchProjectTasks(Number(params.projectId)),
    }),
    component: projectRouteConfig.options.component,
    errorComponent: projectRouteConfig.options.errorComponent,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([indexRoute, myFocusRoute, archivedRoute, projectRoute]),
  ])

  const history = createMemoryHistory({ initialEntries: [initialRoute] })
  const router = createRouter({ routeTree, history })

  return render(<RouterProvider router={router} />)
}

describe('Project Board View', () => {
  let tasksStore: TaskRecord[]

  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSession.mockResolvedValue({
      data: {
        session: { id: 'sess-1' },
        user: { name: 'Operator', email: 'op@mail.local' },
      },
    })

    tasksStore = [
      makeTask({
        id: 1,
        taskNumber: 1,
        title: 'Overdue bug task',
        status: 'in_progress',
        priority: 'high',
        type: 'bug',
        dueDate: '2020-01-01',
        milestoneId: 10,
        milestone: { id: 10, name: 'v1.0 Milestone', state: 'open', targetDate: null },
        labels: [{ id: 1, name: 'urgent', color: 'red' }],
        subtaskCounts: { completed: 2, total: 5 },
      }),
      makeTask({
        id: 2,
        taskNumber: 2,
        title: 'Clean chore task',
        status: 'todo',
        priority: 'low',
        type: 'chore',
        dueDate: '2099-12-31',
        subtaskCounts: { completed: 0, total: 0 },
      }),
      makeTask({
        id: 3,
        taskNumber: 3,
        title: 'Completed past due',
        status: 'done',
        priority: 'medium',
        type: 'feature',
        dueDate: '2020-01-01',
        subtaskCounts: { completed: 1, total: 1 },
      }),
    ]

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString()
        const method = init?.method ?? 'GET'

        if (url === '/api/projects' && method === 'GET') {
          return new Response(JSON.stringify([activeProject]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        if (url === '/api/projects/1' && method === 'GET') {
          return new Response(JSON.stringify(activeProject), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (url === '/api/projects/1/tasks' && method === 'POST') {
          const body = JSON.parse(init?.body as string) as {
            title: string
            status?: TaskRecord['status']
          }
          const status = body.status ?? 'todo'
          const colTasks = tasksStore.filter((t) => t.status === status && t.archivedAt === null)
          const nextPos = colTasks.length > 0 ? Math.max(...colTasks.map((t) => t.position)) + 1 : 0
          const nextNum = tasksStore.length + 1
          const created = makeTask({
            id: nextNum,
            taskNumber: nextNum,
            title: body.title,
            status,
            position: nextPos,
          })
          tasksStore.push(created)
          return new Response(JSON.stringify(created), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        if (url === '/api/projects/1/tasks' && method === 'GET') {
          return new Response(JSON.stringify(tasksStore.filter((t) => t.archivedAt === null)), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        if (url === '/api/projects/1/tasks/reorder' && method === 'POST') {
          const body = JSON.parse(init?.body as string) as {
            status: TaskRecord['status']
            taskIds: number[]
            sourceStatus?: TaskRecord['status']
            sourceTaskIds?: number[]
          }
          body.taskIds.forEach((id, index) => {
            const task = tasksStore.find((t) => t.id === id)
            if (task) {
              task.status = body.status
              task.position = index
            }
          })
          if (body.sourceTaskIds) {
            body.sourceTaskIds.forEach((id, index) => {
              const task = tasksStore.find((t) => t.id === id)
              if (task && body.sourceStatus) {
                task.status = body.sourceStatus
                task.position = index
              }
            })
          }
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        const patchTaskMatch = url.match(/^\/api\/tasks\/(\d+)$/)
        if (patchTaskMatch && method === 'PATCH') {
          const taskId = Number(patchTaskMatch[1])
          const body = JSON.parse(init?.body as string) as { status?: TaskRecord['status'] }
          const task = tasksStore.find((t) => t.id === taskId)
          if (!task) {
            return new Response(JSON.stringify({ message: 'Task not found' }), { status: 404 })
          }
          if (body.status) {
            task.status = body.status
          }
          return new Response(JSON.stringify(task), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        if (url === '/api/projects/1/tasks/archive-done' && method === 'POST') {
          let archivedCount = 0
          tasksStore.forEach((t) => {
            if (t.status === 'done' && t.archivedAt === null) {
              t.archivedAt = '2026-11-12T02:00:00.000Z'
              archivedCount += 1
            }
          })
          return new Response(JSON.stringify({ archivedCount }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        return new Response(JSON.stringify({ message: 'Not found' }), { status: 404 })
      }),
    )
  })

  it('renders all five fixed columns in order and displays card metadata rules', async () => {
    renderBoardApp('/projects/1')

    const columns = await screen.findAllByTestId(/^board-column-/, {}, { timeout: 3000 })
    expect(columns.map((c) => c.getAttribute('data-testid'))).toEqual([
      'board-column-backlog',
      'board-column-todo',
      'board-column-in_progress',
      'board-column-testing',
      'board-column-done',
    ])

    const inProgressCol = screen.getByTestId('board-column-in_progress')
    expect(within(inProgressCol).getByRole('heading', { name: 'In progress' })).toBeInTheDocument()
    expect(within(inProgressCol).getByText('TM-1')).toBeInTheDocument()
    expect(within(inProgressCol).getByText('Overdue bug task')).toBeInTheDocument()
    expect(within(inProgressCol).getByLabelText('Type: Bug')).toBeInTheDocument()
    expect(within(inProgressCol).getByLabelText('Priority: High')).toBeInTheDocument()
    expect(within(inProgressCol).getByText('urgent')).toBeInTheDocument()
    expect(within(inProgressCol).getByText('2/5')).toBeInTheDocument()
    // Overdue and not Done -> red styling
    const overdueDate = within(inProgressCol).getByTestId('task-due-date-TM-1')
    expect(overdueDate.className).toMatch(/red|destructive/)
    // Milestone omitted on board cards
    expect(screen.queryByText('v1.0 Milestone')).not.toBeInTheDocument()

    // Task with 0/0 subtasks hides subtask progress
    const todoCol = screen.getByTestId('board-column-todo')
    expect(within(todoCol).getByText('TM-2')).toBeInTheDocument()
    expect(within(todoCol).queryByText('0/0')).not.toBeInTheDocument()

    // Done task with past due date is NOT styled in red

    const doneCol = screen.getByTestId('board-column-done')
    const doneDate = within(doneCol).getByTestId('task-due-date-TM-3')
    expect(doneDate.className).not.toMatch(/red|destructive/)
  })
  it('quick-adds a task in a specific column with that column status and appends to the bottom', async () => {
    renderBoardApp('/projects/1')

    const inProgressCol = await screen.findByTestId('board-column-in_progress')
    const quickAddInput = within(inProgressCol).getByLabelText('Add task to In progress')

    fireEvent.change(quickAddInput, { target: { value: 'New in-progress task' } })
    fireEvent.submit(quickAddInput.closest('form')!)

    await waitFor(() => {
      expect(within(inProgressCol).getByText('New in-progress task')).toBeInTheDocument()
    })

    const cards = within(inProgressCol).getAllByTestId(/^task-card-/)
    expect(cards.map((c) => c.getAttribute('data-testid'))).toEqual([
      'task-card-TM-1',
      'task-card-TM-4',
    ])
    expect((quickAddInput as HTMLInputElement).value).toBe('')
  })

  it('invokes reorder API when dragging a card to another column via keyboard', async () => {
    renderBoardApp('/projects/1')

    const todoCol = await screen.findByTestId('board-column-todo')
    const inProgressCol = screen.getByTestId('board-column-in_progress')
    const testingCol = screen.getByTestId('board-column-testing')
    const backlogCol = screen.getByTestId('board-column-backlog')
    const doneCol = screen.getByTestId('board-column-done')

    // Provide bounding rects in jsdom so @dnd-kit collision/keyboard coordinates resolve columns
    const cols = [backlogCol, todoCol, inProgressCol, testingCol, doneCol]
    cols.forEach((col, i) => {
      col.getBoundingClientRect = () =>
        ({
          left: i * 300,
          right: i * 300 + 280,
          top: 0,
          bottom: 500,
          width: 280,
          height: 500,
          x: i * 300,
          y: 0,
          toJSON: () => ({}),
        }) as DOMRect
    })

    const card = within(todoCol).getByTestId('task-card-TM-2')
    card.getBoundingClientRect = () =>
      ({
        left: 310,
        right: 570,
        top: 50,
        bottom: 150,
        width: 260,
        height: 100,
        x: 310,
        y: 50,
        toJSON: () => ({}),
      }) as DOMRect

    const tm1Card = within(inProgressCol).getByTestId('task-card-TM-1')
    tm1Card.getBoundingClientRect = () =>
      ({
        left: 610,
        right: 870,
        top: 50,
        bottom: 150,
        width: 260,
        height: 100,
        x: 610,
        y: 50,
        toJSON: () => ({}),
      }) as DOMRect

    const dragHandle = within(card).getByRole('button', { name: 'Drag TM-2' })
    fireEvent.pointerDown(dragHandle, {
      clientX: 350,
      clientY: 100,
      button: 0,
      buttons: 1,
      pointerId: 1,
      isPrimary: true,
    })
    fireEvent.pointerMove(document, {
      clientX: 360,
      clientY: 100,
      button: 0,
      buttons: 1,
      pointerId: 1,
      isPrimary: true,
    })
    fireEvent.pointerMove(document, {
      clientX: 650,
      clientY: 100,
      button: 0,
      buttons: 1,
      pointerId: 1,
      isPrimary: true,
    })
    fireEvent.pointerUp(document, {
      clientX: 650,
      clientY: 100,
      button: 0,
      buttons: 0,
      pointerId: 1,
      isPrimary: true,
    })
    await waitFor(() => {
      const fetchMock = vi.mocked(fetch)
      const reorderCall = fetchMock.mock.calls.find(
        ([u, init]) => u === '/api/projects/1/tasks/reorder' && (init?.method ?? 'GET') === 'POST',
      )
      expect(reorderCall).toBeDefined()
    })
  })

  it('allows changing task status from card status control without redundant GETs or loading blink', async () => {
    renderBoardApp('/projects/1')

    const todoCol = await screen.findByTestId('board-column-todo')
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockClear()

    let sawBoardUnmount = false
    const observer = new MutationObserver(() => {
      if (document.querySelector('[data-testid="board-column-todo"]') === null) {
        sawBoardUnmount = true
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })

    const statusSelect = within(todoCol).getByLabelText('Change status for TM-2')
    fireEvent.change(statusSelect, { target: { value: 'testing' } })

    await waitFor(() => {
      const testingCol = screen.getByTestId('board-column-testing')
      expect(within(testingCol).getByTestId('task-card-TM-2')).toBeInTheDocument()
    })
    observer.disconnect()

    const getCalls = fetchMock.mock.calls
      .filter(([, init]) => (init?.method ?? 'GET') === 'GET')
      .map(([u]) => u)
    expect(sawBoardUnmount).toBe(false)
    expect(getCalls).toEqual([])
  })

  it('archives all Done tasks via Archive all Done button and hides button when Done is empty', async () => {
    renderBoardApp('/projects/1')

    const doneCol = await screen.findByTestId('board-column-done')
    expect(within(doneCol).getByTestId('task-card-TM-3')).toBeInTheDocument()

    const archiveBtn = within(doneCol).getByRole('button', { name: 'Archive all Done' })
    fireEvent.click(archiveBtn)

    await waitFor(() => {
      expect(within(doneCol).queryByTestId('task-card-TM-3')).not.toBeInTheDocument()
    })
    expect(
      within(doneCol).queryByRole('button', { name: 'Archive all Done' }),
    ).not.toBeInTheDocument()
  })
})
