import { fetchProjectHubSummaries } from '@/features/project-hub'
import { fetchProjectMilestones } from '@/features/tasks'
import { fetchProject } from '@/services/fetch-project'
import { fetchProjectTasks } from '@/services/fetch-tasks'
import type {
  MilestoneWithCounts,
  ProjectDetails,
  SubtaskRecord,
  TaskDetailRecord,
  TaskLabelRecord,
  TaskRecord,
} from '@/types'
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
import { Route as taskFullPageRouteConfig } from './$projectId_.tasks.$taskKey'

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
        data: { user: { id: 'user-1', name: 'Operator', email: 'op@mail.local' } },
        isPending: false,
      }),
      fetchAuthMode: vi.fn().mockResolvedValue('password'),
    }) as unknown as Partial<typeof import('@/lib/auth-client')>,
)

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
    commentCount: 0,
    ...overrides,
  }
}

function renderTaskDetailApp(initialRoute = '/projects/1?tab=board') {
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
      milestonesPromise: fetchProjectMilestones(Number(params.projectId)).catch(() => []),
      summariesPromise: fetchProjectHubSummaries().catch(() => []),
    }),
    component: projectRouteConfig.options.component,
    errorComponent: projectRouteConfig.options.errorComponent,
  })

  const taskFullPageRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/projects/$projectId/tasks/$taskKey',
    staticData: taskFullPageRouteConfig.options.staticData,
    loader: (ctx: { params: { projectId: string; taskKey: string } }) =>
      (
        taskFullPageRouteConfig.options.loader as (arg: {
          params: { projectId: string; taskKey: string }
        }) => unknown
      )(ctx),
    pendingComponent: taskFullPageRouteConfig.options.pendingComponent,
    component: taskFullPageRouteConfig.options.component,
    errorComponent: taskFullPageRouteConfig.options.errorComponent,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([
      indexRoute,
      myFocusRoute,
      archivedRoute,
      projectRoute,
      taskFullPageRoute,
    ]),
  ])

  const history = createMemoryHistory({ initialEntries: [initialRoute] })
  const router = createRouter({ routeTree, history })

  return { router, ...render(<RouterProvider router={router} />) }
}

describe('Task Detail Side Panel & Full Page', () => {
  let tasksStore: TaskRecord[]
  let subtasksByTaskId: Record<number, SubtaskRecord[]>
  let labelsStore: TaskLabelRecord[]
  let milestonesStore: MilestoneWithCounts[]

  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSession.mockResolvedValue({
      data: { user: { name: 'Operator', email: 'op@mail.local' }, session: { id: 'sess-1' } },
      error: null,
    })

    tasksStore = [
      makeTask({
        id: 1,
        taskNumber: 1,
        title: 'Design detail panel',
        status: 'todo',
        priority: 'high',
        type: 'feature',
        descriptionMarkdown: 'Initial **markdown** description',
        link: 'https://github.com/org/repo/pull/42',
      }),
      makeTask({
        id: 2,
        taskNumber: 2,
        title: 'Fix auth redirect',
        status: 'in_progress',
        type: 'bug',
      }),
    ]
    subtasksByTaskId = {
      1: [
        {
          id: 101,
          taskId: 1,
          title: 'Add property rows',
          isDone: true,
          position: 0,
          createdAt: '2026-11-12T00:00:00.000Z',
          updatedAt: '2026-11-12T00:00:00.000Z',
        },
      ],
      2: [],
    }
    labelsStore = [
      { id: 10, name: 'frontend', color: 'blue', createdAt: '2026-11-12T00:00:00.000Z' },
      { id: 11, name: 'urgent', color: 'red', createdAt: '2026-11-12T00:00:00.000Z' },
    ]
    milestonesStore = [
      {
        id: 20,
        projectId: 1,
        name: 'v1.0 Launch',
        targetDate: '2026-12-01',
        state: 'open',
        createdAt: '2026-11-12T00:00:00.000Z',
        updatedAt: '2026-11-12T00:00:00.000Z',
        totalTaskCount: 1,
        unfinishedTaskCount: 1,
      },
      {
        id: 21,
        projectId: 1,
        name: 'v0.9 Beta',
        targetDate: '2026-10-01',
        state: 'closed',
        createdAt: '2026-10-01T00:00:00.000Z',
        updatedAt: '2026-10-15T00:00:00.000Z',
        totalTaskCount: 0,
        unfinishedTaskCount: 0,
      },
    ]

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString()

        if (url === '/api/project-hub/summaries') {
          return new Response(JSON.stringify({ projects: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        const method = init?.method ?? 'GET'

        if (url === '/api/projects?includeArchived=false') {
          return new Response(JSON.stringify([activeProject]), { status: 200 })
        }

        if (url === '/api/projects/1' && method === 'GET') {
          return new Response(JSON.stringify(activeProject), { status: 200 })
        }

        if (url === '/api/projects/1/tasks' && method === 'GET') {
          return new Response(JSON.stringify(tasksStore.filter((t) => t.archivedAt === null)), {
            status: 200,
          })
        }

        if (url === '/api/task-labels' && method === 'GET') {
          return new Response(JSON.stringify(labelsStore), { status: 200 })
        }
        if (url === '/api/task-labels' && method === 'POST') {
          const body = JSON.parse(String(init?.body ?? '{}')) as { name: string; color?: string }
          const created: TaskLabelRecord = {
            id: 12,
            name: body.name,
            color: (body.color as TaskLabelRecord['color']) ?? 'green',
            createdAt: '2026-11-12T00:00:00.000Z',
          }
          labelsStore = [...labelsStore, created]
          return new Response(JSON.stringify(created), { status: 201 })
        }

        const labelMutateMatch = /^\/api\/task-labels\/(\d+)$/.exec(url)
        if (labelMutateMatch && method === 'PATCH') {
          const labelId = Number(labelMutateMatch[1])
          const body = JSON.parse(String(init?.body ?? '{}')) as { name?: string; color?: string }
          const idx = labelsStore.findIndex((l) => l.id === labelId)
          if (idx === -1) {
            return new Response(JSON.stringify({ message: 'Label not found' }), { status: 404 })
          }
          const updated: TaskLabelRecord = {
            ...labelsStore[idx],
            name: body.name ?? labelsStore[idx].name,
            color: (body.color as TaskLabelRecord['color']) ?? labelsStore[idx].color,
          }
          labelsStore[idx] = updated
          tasksStore = tasksStore.map((t) => ({
            ...t,
            labels: t.labels.map((l) =>
              l.id === labelId ? { id: updated.id, name: updated.name, color: updated.color } : l,
            ),
          }))
          return new Response(JSON.stringify(updated), { status: 200 })
        }

        if (labelMutateMatch && method === 'DELETE') {
          const labelId = Number(labelMutateMatch[1])
          labelsStore = labelsStore.filter((l) => l.id !== labelId)
          tasksStore = tasksStore.map((t) => ({
            ...t,
            labels: t.labels.filter((l) => l.id !== labelId),
          }))
          return new Response(null, { status: 204 })
        }

        if (url === '/api/projects/1/milestones' && method === 'GET') {
          return new Response(JSON.stringify(milestonesStore), { status: 200 })
        }
        if (url === '/api/projects/1/milestones' && method === 'POST') {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            name: string
            targetDate?: string | null
          }
          const created: MilestoneWithCounts = {
            id: 22,
            projectId: 1,
            name: body.name,
            targetDate: body.targetDate ?? null,
            state: 'open',
            createdAt: '2026-11-12T00:00:00.000Z',
            updatedAt: '2026-11-12T00:00:00.000Z',
            totalTaskCount: 0,
            unfinishedTaskCount: 0,
          }
          milestonesStore = [...milestonesStore, created]
          return new Response(JSON.stringify(created), { status: 201 })
        }

        const taskGetMatch = /^\/api\/tasks\/([^/]+)$/.exec(url)
        if (taskGetMatch && method === 'GET') {
          const keyOrId = decodeURIComponent(taskGetMatch[1])
          const task = tasksStore.find((t) => t.taskKey === keyOrId || String(t.id) === keyOrId)
          if (!task) {
            return new Response(JSON.stringify({ message: 'Task not found' }), { status: 404 })
          }
          const detail: TaskDetailRecord = {
            ...task,
            subtasks: subtasksByTaskId[task.id] ?? [],
            comments: [],
            project: {
              id: activeProject.id,
              name: activeProject.name,
              key: activeProject.key,
              emoji: activeProject.emoji,
              archivedAt: activeProject.archivedAt,
            },
          }
          return new Response(JSON.stringify(detail), { status: 200 })
        }

        const subtaskCreateMatch = /^\/api\/tasks\/(\d+)\/subtasks$/.exec(url)
        if (subtaskCreateMatch && method === 'POST') {
          const taskId = Number(subtaskCreateMatch[1])
          const body = JSON.parse(String(init?.body ?? '{}')) as { title: string }
          const existing = subtasksByTaskId[taskId] ?? []
          const created: SubtaskRecord = {
            id: 100 + existing.length + 1,
            taskId,
            title: body.title,
            isDone: false,
            position: existing.length,
            createdAt: '2026-11-12T00:00:00.000Z',
            updatedAt: '2026-11-12T00:00:00.000Z',
          }
          subtasksByTaskId[taskId] = [...existing, created]
          return new Response(JSON.stringify(created), { status: 201 })
        }

        const subtaskMutateMatch = /^\/api\/subtasks\/(\d+)$/.exec(url)
        if (subtaskMutateMatch && method === 'PATCH') {
          const subtaskId = Number(subtaskMutateMatch[1])
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            title?: string
            isDone?: boolean
          }
          for (const [tid, list] of Object.entries(subtasksByTaskId)) {
            const idx = list.findIndex((s) => s.id === subtaskId)
            if (idx !== -1) {
              const updated: SubtaskRecord = {
                ...list[idx],
                title: body.title ?? list[idx].title,
                isDone: body.isDone ?? list[idx].isDone,
              }
              subtasksByTaskId[Number(tid)] = list.map((s) => (s.id === subtaskId ? updated : s))
              return new Response(JSON.stringify(updated), { status: 200 })
            }
          }
          return new Response(JSON.stringify({ message: 'Subtask not found' }), { status: 404 })
        }

        if (subtaskMutateMatch && method === 'DELETE') {
          const subtaskId = Number(subtaskMutateMatch[1])
          for (const [tid, list] of Object.entries(subtasksByTaskId)) {
            if (list.some((s) => s.id === subtaskId)) {
              subtasksByTaskId[Number(tid)] = list.filter((s) => s.id !== subtaskId)
              return new Response(null, { status: 204 })
            }
          }
          return new Response(JSON.stringify({ message: 'Subtask not found' }), { status: 404 })
        }

        const taskMutateMatch = /^\/api\/tasks\/(\d+)$/.exec(url)
        if (taskMutateMatch && method === 'PATCH') {
          const taskId = Number(taskMutateMatch[1])
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
          const idx = tasksStore.findIndex((t) => t.id === taskId)
          if (idx === -1) {
            return new Response(JSON.stringify({ message: 'Task not found' }), { status: 404 })
          }
          const current = tasksStore[idx]
          const nextMilestone =
            body.milestoneId === undefined
              ? current.milestone
              : body.milestoneId === null
                ? null
                : (() => {
                    const m = milestonesStore.find((ms) => ms.id === body.milestoneId)
                    return m
                      ? { id: m.id, name: m.name, state: m.state, targetDate: m.targetDate }
                      : null
                  })()
          const nextLabels =
            body.labelIds === undefined
              ? current.labels
              : (body.labelIds as number[])
                  .map((lid) => labelsStore.find((l) => l.id === lid))
                  .filter((l): l is TaskLabelRecord => Boolean(l))
                  .map(({ id, name, color }) => ({ id, name, color }))
          const updated: TaskRecord = {
            ...current,
            title: typeof body.title === 'string' ? body.title : current.title,
            descriptionMarkdown:
              typeof body.descriptionMarkdown === 'string'
                ? body.descriptionMarkdown
                : current.descriptionMarkdown,
            status: (body.status as TaskRecord['status']) ?? current.status,
            priority: (body.priority as TaskRecord['priority']) ?? current.priority,
            type: (body.type as TaskRecord['type']) ?? current.type,
            dueDate: body.dueDate !== undefined ? (body.dueDate as string | null) : current.dueDate,
            milestoneId:
              body.milestoneId !== undefined
                ? (body.milestoneId as number | null)
                : current.milestoneId,
            milestone: nextMilestone,
            labels: nextLabels,
            link: typeof body.link === 'string' ? body.link : current.link,
            archivedAt:
              body.archived === true
                ? '2026-11-12T10:00:00.000Z'
                : body.archived === false
                  ? null
                  : current.archivedAt,
          }
          tasksStore[idx] = updated
          return new Response(JSON.stringify(updated), { status: 200 })
        }

        if (taskMutateMatch && method === 'DELETE') {
          const taskId = Number(taskMutateMatch[1])
          tasksStore = tasksStore.filter((t) => t.id !== taskId)
          return new Response(null, { status: 204 })
        }

        return new Response(JSON.stringify({ message: `Unhandled ${method} ${url}` }), {
          status: 404,
        })
      }),
    )
  })

  it('opens Task Detail side panel when clicking a Board card and expands to full page', async () => {
    const { router } = renderTaskDetailApp('/projects/1?tab=board')
    const card = await screen.findByTestId('task-card-TM-1', {}, { timeout: 3000 })
    fireEvent.click(card)

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('TM-1')).toBeInTheDocument()
    expect(within(dialog).getByText('Design detail panel')).toBeInTheDocument()
    expect(router.state.location.search).toEqual(expect.objectContaining({ task: 'TM-1' }))
    expect(screen.getByTestId('board-column-todo')).toBeInTheDocument()

    const expandLink = within(dialog).getByRole('link', { name: /expand/i })
    fireEvent.click(expandLink)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/projects/1/tasks/TM-1')
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Design detail panel' })).toBeInTheDocument()

    const collapseLink = screen.getByRole('link', { name: /back to board|collapse/i })
    fireEvent.click(collapseLink)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/projects/1')
      expect(router.state.location.search).toEqual(expect.objectContaining({ task: 'TM-1' }))
    })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('opens Task Detail side panel directly from ?task=KEY-number search param', async () => {
    renderTaskDetailApp('/projects/1?tab=board&task=TM-2')

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('TM-2')).toBeInTheDocument()
    expect(within(dialog).getByText('Fix auth redirect')).toBeInTheDocument()
  })

  it('edits task title inline, archives/restores, and deletes task after confirmation', async () => {
    renderTaskDetailApp('/projects/1?task=TM-1')

    const dialog = await screen.findByRole('dialog')
    const titleBtn = within(dialog).getByRole('button', { name: 'Design detail panel' })
    fireEvent.click(titleBtn)

    const titleInput = within(dialog).getByRole('textbox', { name: 'Task title' })
    fireEvent.change(titleInput, { target: { value: 'Updated detail panel' } })
    fireEvent.keyDown(titleInput, { key: 'Enter' })

    expect(
      await within(dialog).findByRole('button', { name: 'Updated detail panel' }),
    ).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: /archive task/i }))
    expect(await within(dialog).findByText('Archived')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: /restore task/i }))
    await waitFor(() => {
      expect(within(dialog).queryByText('Archived')).not.toBeInTheDocument()
    })

    fireEvent.click(within(dialog).getByRole('button', { name: /delete task/i }))
    const confirmBtn = await screen.findByRole('button', { name: /delete permanently/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.queryByTestId('task-card-TM-1')).not.toBeInTheDocument()
    })
  })

  it('updates status, priority, type, due date, and milestone (including inline creation & closed display)', async () => {
    tasksStore[0] = {
      ...tasksStore[0],
      milestoneId: 21,
      milestone: {
        id: 21,
        name: 'v0.9 Beta',
        state: 'closed',
        targetDate: '2026-10-01',
      },
    }

    renderTaskDetailApp('/projects/1?task=TM-1')
    const dialog = await screen.findByRole('dialog')

    const statusSelect = await within(dialog).findByLabelText('Task status')
    fireEvent.change(statusSelect, { target: { value: 'in_progress' } })
    await waitFor(() => {
      expect(tasksStore[0].status).toBe('in_progress')
    })

    const prioritySelect = within(dialog).getByLabelText('Task priority')
    fireEvent.change(prioritySelect, { target: { value: 'medium' } })
    await waitFor(() => {
      expect(tasksStore[0].priority).toBe('medium')
    })

    const typeSelect = within(dialog).getByLabelText('Task type')
    fireEvent.change(typeSelect, { target: { value: 'bug' } })
    await waitFor(() => {
      expect(tasksStore[0].type).toBe('bug')
    })

    const dueDateInput = within(dialog).getByLabelText('Due date')
    fireEvent.change(dueDateInput, { target: { value: '2026-12-25' } })
    await waitFor(() => {
      expect(tasksStore[0].dueDate).toBe('2026-12-25')
    })

    // Closed milestone is displayed as current value, while picker lists open milestones
    expect(within(dialog).getByText(/v0\.9 Beta/)).toBeInTheDocument()

    const milestoneTrigger = within(dialog).getByRole('button', { name: /milestone/i })
    fireEvent.click(milestoneTrigger)

    const popover = await screen.findByRole('dialog', { name: /select milestone/i })
    expect(within(popover).getByRole('button', { name: /v1\.0 Launch/i })).toBeInTheDocument()
    expect(within(popover).queryByRole('button', { name: /v0\.9 Beta/i })).not.toBeInTheDocument()

    const newMilestoneInput = within(popover).getByPlaceholderText(/new milestone name/i)
    fireEvent.change(newMilestoneInput, { target: { value: 'v1.1 Polish' } })
    fireEvent.click(within(popover).getByRole('button', { name: /create milestone/i }))

    await waitFor(() => {
      expect(tasksStore[0].milestoneId).toBe(22)
    })
    expect(within(dialog).getByText(/v1\.1 Polish/)).toBeInTheDocument()
  })

  it('searches, creates inline, renames, recolors, and deletes global task labels', async () => {
    renderTaskDetailApp('/projects/1?task=TM-1')
    const dialog = await screen.findByRole('dialog')

    const labelsTrigger = await within(dialog).findByRole('button', { name: /labels/i })
    fireEvent.click(labelsTrigger)

    const popover = await screen.findByRole('dialog', { name: /select labels/i })
    const searchInput = within(popover).getByPlaceholderText(/search or create label/i)

    fireEvent.change(searchInput, { target: { value: 'front' } })
    fireEvent.click(within(popover).getByRole('button', { name: 'frontend' }))
    await waitFor(() => {
      expect(tasksStore[0].labels.map((l) => l.name)).toEqual(['frontend'])
    })

    fireEvent.change(searchInput, { target: { value: 'infra' } })
    const createBtn = await within(popover).findByRole('button', { name: /create "infra"/i })
    fireEvent.click(createBtn)

    await waitFor(() => {
      expect(tasksStore[0].labels.map((l) => l.name)).toEqual(['frontend', 'infra'])
    })

    fireEvent.change(searchInput, { target: { value: '' } })
    const manageInfra = await within(popover).findByRole('button', { name: /manage label infra/i })
    fireEvent.click(manageInfra)

    const renameInput = within(popover).getByRole('textbox', { name: /rename label/i })
    fireEvent.change(renameInput, { target: { value: 'platform' } })
    fireEvent.click(within(popover).getByRole('button', { name: /save label/i }))

    await waitFor(() => {
      expect(labelsStore.find((l) => l.id === 12)?.name).toBe('platform')
    })

    fireEvent.click(within(popover).getByRole('button', { name: /manage label platform/i }))
    fireEvent.click(within(popover).getByRole('button', { name: /color purple/i }))
    await waitFor(() => {
      expect(labelsStore.find((l) => l.id === 12)?.color).toBe('purple')
    })

    fireEvent.click(within(popover).getByRole('button', { name: /manage label urgent/i }))
    fireEvent.click(within(popover).getByRole('button', { name: /delete label/i }))
    await waitFor(() => {
      expect(labelsStore.find((l) => l.id === 11)).toBeUndefined()
    })
  })

  it('renders http(s) Link as external link and plain text as copyable monospace badge', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })

    renderTaskDetailApp('/projects/1?task=TM-1')
    const dialog = await screen.findByRole('dialog')

    const extLink = await within(dialog).findByRole('link', {
      name: 'https://github.com/org/repo/pull/42',
    })
    expect(extLink).toHaveAttribute('target', '_blank')
    expect(extLink).toHaveAttribute('rel', 'noopener noreferrer')

    fireEvent.click(within(dialog).getByRole('button', { name: /edit link/i }))
    const linkInput = within(dialog).getByRole('textbox', { name: 'Task link' })
    fireEvent.change(linkInput, { target: { value: 'feat/task-detail-panel' } })
    fireEvent.keyDown(linkInput, { key: 'Enter' })

    const copyBadge = await within(dialog).findByRole('button', {
      name: /copy feat\/task-detail-panel/i,
    })
    expect(copyBadge).toHaveClass('font-mono')
    fireEvent.click(copyBadge)
    expect(writeText).toHaveBeenCalledWith('feat/task-detail-panel')
  })

  it('toggles Description Markdown Write/Preview and saves on Save click', async () => {
    renderTaskDetailApp('/projects/1?task=TM-1')
    const dialog = await screen.findByRole('dialog')

    const textarea = await within(dialog).findByRole('textbox', { name: 'Description markdown' })
    expect(textarea).toHaveValue('Initial **markdown** description')

    fireEvent.change(textarea, { target: { value: '## Updated Spec\n\nWith **bold** text' } })

    const descriptionSection = textarea.closest('section')!
    const previewTab = within(descriptionSection).getByRole('tab', { name: /preview/i })
    fireEvent.mouseDown(previewTab)
    fireEvent.click(previewTab)

    expect(await within(dialog).findByRole('heading', { name: 'Updated Spec' })).toBeInTheDocument()

    const saveBtn = within(dialog).getByRole('button', { name: /save/i })
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(tasksStore[0].descriptionMarkdown).toBe('## Updated Spec\n\nWith **bold** text')
    })
  })

  it('displays subtask progress and supports add via Enter, toggle, inline edit, and delete', async () => {
    renderTaskDetailApp('/projects/1?task=TM-1')
    const dialog = await screen.findByRole('dialog')

    expect(await within(dialog).findByText('1/1')).toBeInTheDocument()

    const addInput = within(dialog).getByPlaceholderText(/add subtask/i)
    fireEvent.change(addInput, { target: { value: 'Write integration tests' } })
    fireEvent.keyDown(addInput, { key: 'Enter' })

    expect(await within(dialog).findByText('1/2')).toBeInTheDocument()
    expect(within(dialog).getByText('Write integration tests')).toBeInTheDocument()

    const firstCheckbox = within(dialog).getByRole('checkbox', { name: 'Add property rows' })
    fireEvent.click(firstCheckbox)
    expect(await within(dialog).findByText('0/2')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Write integration tests' }))
    const editSubtaskInput = within(dialog).getByRole('textbox', { name: 'Edit subtask title' })
    fireEvent.change(editSubtaskInput, { target: { value: 'Write full-page tests' } })
    fireEvent.keyDown(editSubtaskInput, { key: 'Enter' })

    expect(
      await within(dialog).findByRole('button', { name: 'Write full-page tests' }),
    ).toBeInTheDocument()

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete subtask Add property rows' }),
    )
    expect(await within(dialog).findByText('0/1')).toBeInTheDocument()
    expect(within(dialog).queryByText('Add property rows')).not.toBeInTheDocument()
  })

  it('clears stale task immediately when switching ?task= key directly', async () => {
    const { router } = renderTaskDetailApp('/projects/1?task=TM-1')
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Design detail panel')).toBeInTheDocument()

    let resolveSecondFetch!: (res: Response) => void
    const pendingFetch = new Promise<Response>((resolve) => {
      resolveSecondFetch = resolve
    })
    const fetchSpy = vi.mocked(globalThis.fetch)
    const previousImpl = fetchSpy.getMockImplementation()
    fetchSpy.mockImplementation((input, init) => {
      if (String(input) === '/api/tasks/TM-2' && (!init?.method || init.method === 'GET')) {
        return pendingFetch
      }
      if (previousImpl) {
        return previousImpl(input, init)
      }
      return Promise.reject(new Error(`Unexpected fetch: ${String(input)}`))
    })

    await router.navigate({
      to: '/projects/$projectId',
      params: { projectId: '1' },
      search: { task: 'TM-2' },
    })

    await waitFor(() => {
      expect(within(dialog).queryByText('Design detail panel')).not.toBeInTheDocument()
    })

    resolveSecondFetch(
      new Response(
        JSON.stringify({
          ...tasksStore[0],
          id: 2,
          taskNumber: 2,
          taskKey: 'TM-2',
          title: 'Second task',
          project: { id: 1, name: 'Task Manager', keyPrefix: 'TM', archivedAt: null },
          subtasks: [],
          comments: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    expect(await within(dialog).findByText('Second task')).toBeInTheDocument()
  })

  it('rejects full-page task route when $projectId does not match task.projectId', async () => {
    renderTaskDetailApp('/projects/999/tasks/TM-1')

    expect(await screen.findByText(/404|not found/i)).toBeInTheDocument()
    expect(screen.queryByText('Design detail panel')).not.toBeInTheDocument()
  })

  it('rejects side panel task when $projectId does not match task.projectId', async () => {
    renderTaskDetailApp('/projects/999?task=TM-1')

    const dialog = await screen.findByRole('dialog')
    expect(
      await within(dialog).findByText(/Task not found in this project \(404\)/),
    ).toBeInTheDocument()
    expect(within(dialog).queryByText('Design detail panel')).not.toBeInTheDocument()
  })
})
