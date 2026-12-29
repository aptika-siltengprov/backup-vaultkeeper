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
const mockCollisionOverride = vi.hoisted(() => ({ targetId: null as string | null }))

vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>()
  return {
    ...actual,
    closestCorners: (...args: Parameters<typeof actual.closestCorners>) => {
      if (mockCollisionOverride.targetId) {
        return [{ id: mockCollisionOverride.targetId }]
      }
      return actual.closestCorners(...args)
    },
  }
})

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

interface ReorderPayload {
  status: string
  taskIds: number[]
  sourceStatus?: string
  sourceTaskIds?: number[]
}

function makeProject(overrides: Partial<ProjectDetails> = {}): ProjectDetails {
  return {
    id: 1,
    name: 'Task Manager',
    key: 'TM',
    emoji: '📦',
    overviewMarkdown: '',
    taskSeq: 30,
    archivedAt: null,
    createdAt: '2026-11-12T00:00:00.000Z',
    updatedAt: '2026-11-12T00:00:00.000Z',
    activeTaskCount: 15,
    archivedTaskCount: 0,
    ...overrides,
  }
}

function makeTask(overrides: Partial<TaskRecord> & { id: number; taskNumber: number }): TaskRecord {
  return {
    projectId: 1,
    taskKey: `TM-${overrides.taskNumber}`,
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

function makeColumnTasks(count: number, status: TaskRecord['status'], startId = 1): TaskRecord[] {
  return Array.from({ length: count }, (_, idx) =>
    makeTask({
      id: startId + idx,
      taskNumber: startId + idx,
      title: `${status} task ${idx + 1}`,
      status,
      position: idx,
    }),
  )
}

function setRect(el: Element, left: number, top: number, width: number, height: number) {
  el.getBoundingClientRect = () =>
    ({
      left,
      right: left + width,
      top,
      bottom: top + height,
      width,
      height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect
}

function layoutColumnsAndCards(backlogCol: HTMLElement, todoCol: HTMLElement, backlogCount = 10) {
  const allCols = [
    backlogCol,
    todoCol,
    screen.getByTestId('board-column-in_progress'),
    screen.getByTestId('board-column-testing'),
    screen.getByTestId('board-column-done'),
  ]
  allCols.forEach((col, i) => setRect(col, i * 300, 0, 280, 1400))

  for (let i = 0; i < backlogCount; i++) {
    const card = within(backlogCol).getByTestId(`task-card-TM-${i + 1}`)
    setRect(card, 10, i * 100, 260, 80)
  }

  const todoCard = within(todoCol).queryByTestId('task-card-TM-100')
  if (todoCard) setRect(todoCard, 310, 0, 260, 80)
  return todoCard
}

function dragPointer(
  handle: Element,
  from: { x: number; y: number },
  to: { x: number; y: number },
  pointerId: number,
) {
  fireEvent.pointerDown(handle, {
    clientX: from.x,
    clientY: from.y,
    button: 0,
    buttons: 1,
    pointerId,
    isPrimary: true,
  })
  fireEvent.pointerMove(document, {
    clientX: from.x + 6,
    clientY: from.y + 6,
    button: 0,
    buttons: 1,
    pointerId,
    isPrimary: true,
  })
  fireEvent.pointerMove(document, {
    clientX: to.x,
    clientY: to.y,
    button: 0,
    buttons: 1,
    pointerId,
    isPrimary: true,
  })
  fireEvent.pointerUp(document, {
    clientX: to.x,
    clientY: to.y,
    button: 0,
    buttons: 0,
    pointerId,
    isPrimary: true,
  })
}

function renderBoardApp() {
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
    history: createMemoryHistory({ initialEntries: ['/projects/1?tab=board'] }),
  })
  return { router, ...render(<RouterProvider router={router} />) }
}

describe('Project Board Column Limit DnD', () => {
  let tasks: TaskRecord[]
  let reorderPayloads: ReorderPayload[]

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    mockCollisionOverride.targetId = null
    reorderPayloads = []
    mockGetSession.mockResolvedValue({
      data: { session: { id: 'sess-1' }, user: { name: 'Operator', email: 'op@mail.local' } },
    })

    const backlogTasks = makeColumnTasks(14, 'backlog', 1) // ids 1..14, pos 0..13
    const todoTask = makeTask({
      id: 100,
      taskNumber: 100,
      title: 'Incoming todo task',
      status: 'todo',
      position: 0,
    })
    tasks = [...backlogTasks, todoTask]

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
        if (url === '/api/projects/1' && method === 'GET') {
          return new Response(JSON.stringify(makeProject()), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (url === '/api/projects/1/tasks' && method === 'GET') {
          return new Response(JSON.stringify(tasks), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (url === '/api/projects/1/tasks/reorder' && method === 'POST') {
          const payload = JSON.parse(init?.body as string) as ReorderPayload
          reorderPayloads.push(payload)
          payload.taskIds.forEach((id, idx) => {
            const task = tasks.find((t) => t.id === id)
            if (task) {
              task.status = payload.status as TaskRecord['status']
              task.position = idx
            }
          })
          if (payload.sourceTaskIds && payload.sourceStatus) {
            payload.sourceTaskIds.forEach((id, idx) => {
              const task = tasks.find((t) => t.id === id)
              if (task) {
                task.status = payload.sourceStatus as TaskRecord['status']
                task.position = idx
              }
            })
          }
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        return new Response(JSON.stringify({ message: 'Not found' }), { status: 404 })
      }),
    )
  })

  it('preserves hidden cards order at the bottom when dragging within and onto a visible card in a truncated column', async () => {
    renderBoardApp()

    const backlogCol = await screen.findByTestId('board-column-backlog')
    const todoCol = screen.getByTestId('board-column-todo')
    const todoCard = layoutColumnsAndCards(backlogCol, todoCol)!

    // 1. Drag TM-1 down over TM-2 within truncated Backlog column
    const tm1Handle = within(within(backlogCol).getByTestId('task-card-TM-1')).getByRole('button', {
      name: 'Drag TM-1',
    })
    dragPointer(tm1Handle, { x: 100, y: 40 }, { x: 100, y: 140 }, 1)

    await waitFor(() => {
      expect(reorderPayloads).toHaveLength(1)
    })
    expect(reorderPayloads[0]).toEqual({
      status: 'backlog',
      taskIds: [2, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    })

    // Sync DOM rects to match reordered column [2, 1, 3, ...] before drag 2
    setRect(within(backlogCol).getByTestId('task-card-TM-2'), 10, 0, 260, 80)
    setRect(within(backlogCol).getByTestId('task-card-TM-1'), 10, 100, 260, 80)

    // 2. Drag TM-100 from Todo into Backlog over TM-2 (top slot, index 0)
    const tm100Handle = within(todoCard).getByRole('button', { name: 'Drag TM-100' })
    dragPointer(tm100Handle, { x: 350, y: 40 }, { x: 100, y: 40 }, 2)

    await waitFor(() => {
      expect(reorderPayloads).toHaveLength(2)
    })
    expect(reorderPayloads[1].status).toBe('backlog')
    expect(reorderPayloads[1].sourceStatus).toBe('todo')
    expect(reorderPayloads[1].sourceTaskIds).toEqual([])
    expect(reorderPayloads[1].taskIds).toHaveLength(15)
    expect(reorderPayloads[1].taskIds[0]).toBe(100)
    expect(reorderPayloads[1].taskIds.slice(-4)).toEqual([11, 12, 13, 14])
  })

  it('inserts at the bottom of the visible slice when dropped onto a truncated column container', async () => {
    renderBoardApp()

    const backlogCol = await screen.findByTestId('board-column-backlog')
    const todoCol = screen.getByTestId('board-column-todo')
    const todoCard = layoutColumnsAndCards(backlogCol, todoCol)!

    // Force collision detection to resolve the Backlog column container itself (no overItem)
    mockCollisionOverride.targetId = 'column-backlog'
    const tm100Handle = within(todoCard).getByRole('button', { name: 'Drag TM-100' })
    dragPointer(tm100Handle, { x: 350, y: 40 }, { x: 140, y: 1350 }, 3)

    await waitFor(() => {
      expect(reorderPayloads).toHaveLength(1)
    })
    expect(reorderPayloads[0]).toEqual({
      status: 'backlog',
      sourceStatus: 'todo',
      sourceTaskIds: [],
      taskIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100, 11, 12, 13, 14],
    })
  })

  it('hides Show less once tasks leave an expanded column so count is within the limit', async () => {
    tasks = makeColumnTasks(11, 'backlog', 1)
    renderBoardApp()

    const backlogCol = await screen.findByTestId('board-column-backlog')
    const todoCol = screen.getByTestId('board-column-todo')
    fireEvent.click(within(backlogCol).getByRole('button', { name: 'Show 1 more (1 remaining)' }))
    expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(11)
    expect(within(backlogCol).getByRole('button', { name: 'Show less' })).toBeInTheDocument()

    layoutColumnsAndCards(backlogCol, todoCol, 11)
    mockCollisionOverride.targetId = 'column-todo'
    const tm1Handle = within(within(backlogCol).getByTestId('task-card-TM-1')).getByRole('button', {
      name: 'Drag TM-1',
    })
    dragPointer(tm1Handle, { x: 100, y: 40 }, { x: 400, y: 40 }, 4)

    await waitFor(() => {
      expect(within(backlogCol).getAllByTestId(/^task-card-/)).toHaveLength(10)
    })
    expect(within(backlogCol).queryByRole('button', { name: 'Show less' })).not.toBeInTheDocument()
  })
})
