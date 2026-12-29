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
        data: { user: { id: 'user-1', name: 'Operator', email: 'op@mail.local' } },
        isPending: false,
      }),
      fetchAuthMode: vi.fn().mockResolvedValue('password'),
    }) as unknown as Partial<typeof import('@/lib/auth-client')>,
)

const activeProject: ProjectDetails = {
  id: 1,
  name: 'App Core',
  key: 'APP',
  emoji: '📦',
  overviewMarkdown: '',
  taskSeq: 10,
  archivedAt: null,
  createdAt: '2026-11-12T00:00:00.000Z',
  updatedAt: '2026-11-12T00:00:00.000Z',
  activeTaskCount: 4,
  archivedTaskCount: 0,
}

function makeTask(overrides: Partial<TaskRecord> & { id: number; taskNumber: number }): TaskRecord {
  return {
    projectId: 1,
    taskKey: `APP-${overrides.taskNumber}`,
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

function renderTableApp(initialRoute = '/projects/1?tab=table') {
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

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([indexRoute, myFocusRoute, archivedRoute, projectRoute]),
  ])

  const history = createMemoryHistory({ initialEntries: [initialRoute] })
  const router = createRouter({ routeTree, history })

  return { router, ...render(<RouterProvider router={router} />) }
}

function getTableBodyRowKeys(): string[] {
  const table = screen.getByRole('table')
  const rows = within(table).getAllByRole('row').slice(1)
  return rows.map((row) => {
    const firstCell = within(row).getAllByRole('cell')[0]
    return firstCell?.textContent?.trim() ?? ''
  })
}

describe('Project Table View', () => {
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
        taskNumber: 2,
        title: 'Beta bug',
        status: 'done',
        priority: 'low',
        type: 'bug',
        dueDate: '2026-12-01',
        milestoneId: 10,
        milestone: { id: 10, name: 'Beta', state: 'open', targetDate: null },
        labels: [{ id: 1, name: 'frontend', color: 'blue' }],
      }),
      makeTask({
        id: 2,
        taskNumber: 10,
        title: 'Alpha feature',
        status: 'backlog',
        priority: 'high',
        type: 'feature',
        dueDate: '2026-11-15',
        milestoneId: 20,
        milestone: { id: 20, name: 'Alpha', state: 'open', targetDate: null },
        labels: [{ id: 2, name: 'backend', color: 'green' }],
      }),
      makeTask({
        id: 3,
        taskNumber: 1,
        title: 'Gamma chore',
        status: 'in_progress',
        priority: 'none',
        type: 'chore',
        dueDate: null,
        milestoneId: null,
        milestone: null,
        labels: [],
      }),
      makeTask({
        id: 4,
        taskNumber: 5,
        title: 'Delta testing',
        status: 'testing',
        priority: 'medium',
        type: 'feature',
        dueDate: null,
        milestoneId: null,
        milestone: null,
        labels: [{ id: 1, name: 'frontend', color: 'blue' }],
      }),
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

        if (url === '/api/projects/1/tasks' && method === 'GET') {
          return new Response(JSON.stringify(tasksStore.filter((t) => t.archivedAt === null)), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        if (url === '/api/projects/1/milestones' && method === 'GET') {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        if (url === '/api/task-labels' && method === 'GET') {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        const taskPatchMatch = /^\/api\/tasks\/(\d+)$/.exec(url)
        if (taskPatchMatch && method === 'PATCH') {
          const taskId = Number(taskPatchMatch[1])
          const body = JSON.parse(init?.body as string) as Partial<TaskRecord>
          const idx = tasksStore.findIndex((t) => t.id === taskId)
          if (idx === -1) {
            return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
          }
          tasksStore[idx] = { ...tasksStore[idx], ...body }
          return new Response(JSON.stringify(tasksStore[idx]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        if (url.startsWith('/api/tasks/') && method === 'GET') {
          const keyOrId = url.replace('/api/tasks/', '')
          const found = tasksStore.find((t) => t.taskKey === keyOrId || String(t.id) === keyOrId)
          if (!found) {
            return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
          }
          return new Response(
            JSON.stringify({
              ...found,
              subtasks: [],
              comments: [],
              project: {
                id: activeProject.id,
                name: activeProject.name,
                key: activeProject.key,
                emoji: activeProject.emoji,
                archivedAt: activeProject.archivedAt,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }

        return new Response(JSON.stringify({ error: `Unhandled ${method} ${url}` }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        })
      }),
    )
  })

  it('displays all unarchived tasks with 8 columns sorted newest-first by default and supports domain-aware column sorting', async () => {
    renderTableApp('/projects/1?tab=table')

    const tableTab = await screen.findByRole('tab', { name: 'Table' }, { timeout: 4000 })
    expect(tableTab).toBeInTheDocument()
    fireEvent.mouseDown(tableTab)
    fireEvent.click(tableTab)

    await waitFor(() => {
      expect(screen.getByRole('table')).toBeInTheDocument()
    })

    const table = screen.getByRole('table')
    for (const heading of [
      'ID',
      'Title',
      'Type',
      'Status',
      'Priority',
      'Due date',
      'Milestone',
      'Labels',
    ]) {
      expect(
        within(table).getByRole('columnheader', { name: new RegExp(heading, 'i') }),
      ).toBeInTheDocument()
    }

    // Default: newest-first (taskNumber desc): APP-10, APP-5, APP-2, APP-1
    expect(getTableBodyRowKeys()).toEqual(['APP-10', 'APP-5', 'APP-2', 'APP-1'])

    // Click ID header: currently desc -> clicking toggles to asc: APP-1, APP-2, APP-5, APP-10 (numeric, APP-2 before APP-10)
    fireEvent.click(within(table).getByRole('button', { name: /Sort by ID/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-1', 'APP-2', 'APP-5', 'APP-10'])

    // Sort by Status (asc: Backlog -> To do -> In progress -> Testing -> Done)
    fireEvent.click(within(table).getByRole('button', { name: /Sort by Status/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-10', 'APP-1', 'APP-5', 'APP-2'])

    // Sort by Priority (asc: None -> Low -> Medium -> High)
    fireEvent.click(within(table).getByRole('button', { name: /Sort by Priority/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-1', 'APP-2', 'APP-5', 'APP-10'])

    // Sort by Priority desc (High -> Medium -> Low -> None)
    fireEvent.click(within(table).getByRole('button', { name: /Sort by Priority/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-10', 'APP-5', 'APP-2', 'APP-1'])

    // Sort by Due date: nulls always last in both asc and desc
    fireEvent.click(within(table).getByRole('button', { name: /Sort by Due date/i }))
    expect(getTableBodyRowKeys().slice(0, 2)).toEqual(['APP-10', 'APP-2'])
    fireEvent.click(within(table).getByRole('button', { name: /Sort by Due date/i }))
    expect(getTableBodyRowKeys().slice(0, 2)).toEqual(['APP-2', 'APP-10'])

    // Sort by Milestone: nulls always last in both asc and desc
    fireEvent.click(within(table).getByRole('button', { name: /Sort by Milestone/i }))
    expect(getTableBodyRowKeys().slice(0, 2)).toEqual(['APP-10', 'APP-2'])
    fireEvent.click(within(table).getByRole('button', { name: /Sort by Milestone/i }))
    expect(getTableBodyRowKeys().slice(0, 2)).toEqual(['APP-2', 'APP-10'])

    // Sort by Labels: empty labels always last in both asc and desc
    fireEvent.click(within(table).getByRole('button', { name: /Sort by Labels/i }))
    expect(getTableBodyRowKeys()[3]).toBe('APP-1')
    fireEvent.click(within(table).getByRole('button', { name: /Sort by Labels/i }))
    expect(getTableBodyRowKeys()[3]).toBe('APP-1')
  }, 15000)

  it('filters tasks client-side by Status, Type, Priority, Label (including Unlabeled), and Milestone (including No milestone) with OR within and AND across filters', async () => {
    renderTableApp('/projects/1?tab=table')

    await waitFor(() => {
      expect(screen.getByRole('table')).toBeInTheDocument()
    })

    // Initially all 4 tasks visible: APP-10 (backlog, high, feature, Alpha, backend), APP-5 (testing, medium, feature, null, frontend), APP-2 (done, low, bug, Beta, frontend), APP-1 (in_progress, none, chore, null, [])
    expect(getTableBodyRowKeys()).toEqual(['APP-10', 'APP-5', 'APP-2', 'APP-1'])
    const filtersRegion = screen.getByRole('region', { name: 'Task filters' })

    // Filter Status: Backlog OR In progress -> APP-10, APP-1
    fireEvent.click(within(filtersRegion).getByRole('combobox', { name: /^status/i }))
    const statusPopover = screen.getByRole('listbox')
    fireEvent.click(within(statusPopover).getByRole('option', { name: /Backlog/i }))
    fireEvent.click(within(statusPopover).getByRole('option', { name: /In progress/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-10', 'APP-1'])

    // AND Priority: High -> only APP-10
    fireEvent.click(within(filtersRegion).getByRole('combobox', { name: /^priority/i }))
    const priorityPopover = screen.getByRole('listbox')
    fireEvent.click(within(priorityPopover).getByRole('option', { name: /High/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-10'])

    // Clear filters -> all 4 back
    fireEvent.click(within(filtersRegion).getByRole('button', { name: /clear filters/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-10', 'APP-5', 'APP-2', 'APP-1'])

    // Filter Label: Unlabeled -> APP-1; OR frontend -> APP-5, APP-2, APP-1
    fireEvent.click(within(filtersRegion).getByRole('combobox', { name: /^label/i }))
    const labelPopover = screen.getByRole('listbox')
    fireEvent.click(within(labelPopover).getByRole('option', { name: /Unlabeled/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-1'])
    fireEvent.click(within(labelPopover).getByRole('option', { name: /frontend/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-5', 'APP-2', 'APP-1'])

    // AND Type: Bug -> only APP-2
    fireEvent.click(within(filtersRegion).getByRole('combobox', { name: /^type/i }))
    const typePopover = screen.getByRole('listbox')
    fireEvent.click(within(typePopover).getByRole('option', { name: /Bug/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-2'])

    // Clear filters -> test Milestone: No milestone OR Beta -> APP-5, APP-2, APP-1
    fireEvent.click(within(filtersRegion).getByRole('button', { name: /clear filters/i }))
    fireEvent.click(within(filtersRegion).getByRole('combobox', { name: /^milestone/i }))
    const milestonePopover = screen.getByRole('listbox')
    fireEvent.click(within(milestonePopover).getByRole('option', { name: /No milestone/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-5', 'APP-1'])
    fireEvent.click(within(milestonePopover).getByRole('option', { name: /Beta/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-5', 'APP-2', 'APP-1'])

    // Clear filters -> test Search tasks by title or taskKey
    fireEvent.click(within(filtersRegion).getByRole('button', { name: /clear filters/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-10', 'APP-5', 'APP-2', 'APP-1'])
    fireEvent.click(within(filtersRegion).getByRole('combobox', { name: /^Search tasks/i }))
    const searchInput = screen.getByPlaceholderText('Search by title or key...')
    fireEvent.change(searchInput, { target: { value: 'Gamma' } })
    expect(getTableBodyRowKeys()).toEqual(['APP-1'])
    fireEvent.change(searchInput, { target: { value: 'APP-10' } })
    expect(getTableBodyRowKeys()).toEqual(['APP-10'])
  }, 15000)

  it('allows inline Status and Priority edits without opening the side panel and immediately persists updates', async () => {
    renderTableApp('/projects/1?tab=table')

    await waitFor(() => {
      expect(screen.getByRole('table')).toBeInTheDocument()
    })

    const statusSelect = screen.getByLabelText('Status for APP-10') as HTMLSelectElement
    expect(statusSelect.value).toBe('backlog')
    fireEvent.click(statusSelect)
    fireEvent.change(statusSelect, { target: { value: 'testing' } })

    await waitFor(() => {
      expect(tasksStore.find((t) => t.taskKey === 'APP-10')?.status).toBe('testing')
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    const prioritySelect = screen.getByLabelText('Priority for APP-10') as HTMLSelectElement
    expect(prioritySelect.value).toBe('high')
    fireEvent.click(prioritySelect)
    fireEvent.change(prioritySelect, { target: { value: 'low' } })

    await waitFor(() => {
      expect(tasksStore.find((t) => t.taskKey === 'APP-10')?.priority).toBe('low')
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the task side panel on row click while preserving active filters and sort order', async () => {
    const { router } = renderTableApp('/projects/1?tab=table')

    await waitFor(() => {
      expect(screen.getByRole('table')).toBeInTheDocument()
    })

    const table = screen.getByRole('table')
    const filtersRegion = screen.getByRole('region', { name: 'Task filters' })

    // Sort by Priority asc (None -> Low -> Medium -> High)
    fireEvent.click(within(table).getByRole('button', { name: /Sort by Priority/i }))
    // Filter by Label: frontend -> APP-2 (low), APP-5 (medium)
    fireEvent.click(within(filtersRegion).getByRole('combobox', { name: /^label/i }))
    fireEvent.click(screen.getByRole('option', { name: /frontend/i }))
    expect(getTableBodyRowKeys()).toEqual(['APP-2', 'APP-5'])

    // Click row for APP-5
    fireEvent.click(screen.getByText('Delta testing'))

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })
    expect(router.state.location.search).toMatchObject({ tab: 'table', task: 'APP-5' })

    // Close side panel -> filters and sort order remain intact
    fireEvent.click(screen.getByRole('button', { name: /close/i }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(getTableBodyRowKeys()).toEqual(['APP-2', 'APP-5'])
  })
})
