import { deleteProject } from '@/services/delete-project'
import { deleteTask } from '@/services/delete-task'
import { fetchArchivedTasks } from '@/services/fetch-archived-tasks'
import { fetchProjects } from '@/services/fetch-projects'
import { updateProject } from '@/services/update-project'
import { updateTask } from '@/services/update-task'
import type { Project, TaskWithProjectRecord } from '@/types'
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
import { Route as archivedRouteConfig } from './archived'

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

vi.mock('@/services/fetch-archived-tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/fetch-archived-tasks')>()
  return {
    ...actual,
    fetchArchivedTasks: vi.fn(),
  }
})

vi.mock('@/services/update-project', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/update-project')>()
  return {
    ...actual,
    updateProject: vi.fn(),
  }
})

vi.mock('@/services/delete-project', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/delete-project')>()
  return {
    ...actual,
    deleteProject: vi.fn(),
  }
})

vi.mock('@/services/update-task', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/update-task')>()
  return {
    ...actual,
    updateTask: vi.fn(),
  }
})

vi.mock('@/services/delete-task', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/delete-task')>()
  return {
    ...actual,
    deleteTask: vi.fn(),
  }
})

const activeProject: Project = {
  id: 1,
  name: 'App Core',
  key: 'APP',
  emoji: '🚀',
  overviewMarkdown: '',
  taskSeq: 5,
  archivedAt: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
}

const archivedProject: Project = {
  id: 2,
  name: 'Legacy Tool',
  key: 'LEG',
  emoji: '🗄️',
  overviewMarkdown: '',
  taskSeq: 2,
  archivedAt: '2026-11-10T00:00:00.000Z',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-11-10T00:00:00.000Z',
}

const archivedTask1: TaskWithProjectRecord = {
  id: 101,
  projectId: 1,
  taskNumber: 4,
  taskKey: 'APP-4',
  title: 'Ship auth flow',
  descriptionMarkdown: '',
  status: 'done',
  priority: 'medium',
  type: 'feature',
  dueDate: null,
  milestoneId: null,
  link: '',
  position: 0,
  archivedAt: '2026-11-11T00:00:00.000Z',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-11T00:00:00.000Z',
  labels: [],
  milestone: null,
  subtaskCounts: { completed: 0, total: 0 },
  project: {
    id: 1,
    name: 'App Core',
    key: 'APP',
    emoji: '🚀',
    archivedAt: null,
  },
}

const archivedTask2: TaskWithProjectRecord = {
  ...archivedTask1,
  id: 102,
  projectId: 2,
  taskNumber: 1,
  taskKey: 'LEG-1',
  title: 'Old migration task',
  status: 'in_progress',
  project: {
    id: 2,
    name: 'Legacy Tool',
    key: 'LEG',
    emoji: '🗄️',
    archivedAt: '2026-11-10T00:00:00.000Z',
  },
}

function renderArchivedApp(initialRoute = '/archived') {
  const rootRoute = createRootRoute({ component: Outlet })

  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    component: RootLayout,
  })

  const archivedRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/archived',
    loader: async () => ({
      projectsPromise: fetchProjects(true),
      archivedTasksPromise: fetchArchivedTasks(),
    }),
    component: archivedRouteConfig.options.component,
    errorComponent: archivedRouteConfig.options.errorComponent,
  })
  const routeTree = rootRoute.addChildren([authRoute.addChildren([archivedRoute])])
  const history = createMemoryHistory({ initialEntries: [initialRoute] })
  const router = createRouter({ routeTree, history })

  return render(<RouterProvider router={router} />)
}

describe('/archived page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSession.mockResolvedValue({
      data: { session: { id: 'sess-1' }, user: { name: 'Operator' } },
    })
    vi.mocked(fetchProjects).mockImplementation(async (includeArchived) =>
      includeArchived ? [activeProject, archivedProject] : [activeProject],
    )
    vi.mocked(fetchArchivedTasks).mockResolvedValue([archivedTask1, archivedTask2])
  })

  it('renders Archived Projects and Archived Tasks tabs', async () => {
    renderArchivedApp()

    expect(
      await screen.findByRole('tab', { name: /archived projects/i }, { timeout: 5000 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /archived tasks/i })).toBeInTheDocument()
    expect(await screen.findByText('Legacy Tool')).toBeInTheDocument()
  })

  it('restores and permanently deletes an archived project', async () => {
    vi.mocked(updateProject).mockResolvedValue({
      success: true,
      data: { ...archivedProject, archivedAt: null },
    })
    vi.mocked(deleteProject).mockResolvedValue({ success: true })
    renderArchivedApp()
    const row = await screen.findByTestId('archived-project-2', {}, { timeout: 5000 })

    fireEvent.click(within(row).getByRole('button', { name: /restore/i }))
    await waitFor(() => {
      expect(updateProject).toHaveBeenCalledWith(2, { archived: false })
    })
    await waitFor(() => {
      expect(fetchProjects).toHaveBeenCalledWith(true)
    })
    const refreshedRow = await screen.findByTestId('archived-project-2')
    fireEvent.click(
      await within(refreshedRow).findByRole('button', { name: /delete permanently/i }),
    )
    const alertDialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(alertDialog).getByRole('button', { name: /delete permanently/i }))

    await waitFor(() => {
      expect(deleteProject).toHaveBeenCalledWith(2)
    })
  })

  it('filters archived tasks by project, restores a task, and permanently deletes a task', async () => {
    vi.mocked(updateTask).mockResolvedValue({
      success: true,
      data: { ...archivedTask1, archivedAt: null },
    })
    vi.mocked(deleteTask).mockResolvedValue({ success: true })

    renderArchivedApp()
    const tasksTab = await screen.findByRole('tab', { name: /archived tasks/i }, { timeout: 5000 })
    fireEvent.mouseDown(tasksTab)
    fireEvent.click(tasksTab)

    expect(await screen.findByText('Ship auth flow')).toBeInTheDocument()
    expect(screen.getByText('Old migration task')).toBeInTheDocument()

    // Filter by project
    const projectFilter = screen.getByLabelText(/filter by project/i)
    vi.mocked(fetchArchivedTasks).mockResolvedValueOnce([archivedTask1])
    fireEvent.change(projectFilter, { target: { value: '1' } })

    await waitFor(() => {
      expect(fetchArchivedTasks).toHaveBeenCalledWith(1)
    })

    // Restore task
    const taskRow = await screen.findByTestId('archived-task-101')
    fireEvent.click(within(taskRow).getByRole('button', { name: /restore/i }))
    await waitFor(() => {
      expect(updateTask).toHaveBeenCalledWith(101, { archived: false })
    })

    await waitFor(() => {
      expect(fetchArchivedTasks).toHaveBeenLastCalledWith(1)
    })
    const refreshedTaskRow = await screen.findByTestId('archived-task-101')
    fireEvent.click(
      await within(refreshedTaskRow).findByRole('button', { name: /delete permanently/i }),
    )
    const alertDialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(alertDialog).getByRole('button', { name: /delete permanently/i }))

    await waitFor(() => {
      expect(deleteTask).toHaveBeenCalledWith(101)
    })
  })
})
