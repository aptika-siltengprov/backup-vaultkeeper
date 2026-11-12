import { fetchProject } from '@/services/fetch-projects'
import { fetchProjectTasks } from '@/services/fetch-tasks'
import type { ProjectDetails } from '@/types'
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
        getSession: () => mockGetSession(),
        signOut: () => Promise.resolve(),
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

const activeProject: ProjectDetails = {
  id: 1,
  name: 'Task Manager',
  key: 'TM',
  emoji: '📦',
  overviewMarkdown: '# Architecture\n\n- Item one',
  taskSeq: 0,
  archivedAt: null,
  createdAt: '2026-11-12T00:00:00.000Z',
  updatedAt: '2026-11-12T00:00:00.000Z',
  activeTaskCount: 0,
  archivedTaskCount: 0,
}

const archivedProject: ProjectDetails = {
  ...activeProject,
  id: 2,
  name: 'Legacy Tool',
  key: 'LEG',
  emoji: '🗄️',
  archivedAt: '2026-11-10T00:00:00.000Z',
}

function renderProjectApp(initialRoute = '/projects/1') {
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
    validateSearch: (search: Record<string, unknown>) => ({
      tab:
        search.tab === 'board' ||
        search.tab === 'table' ||
        search.tab === 'overview' ||
        search.tab === 'milestones'
          ? search.tab
          : undefined,
    }),
    staticData: {
      breadcrumb: (data: unknown) => {
        const loaderData = data as { projectPromise?: Promise<ProjectDetails> } | undefined
        if (loaderData?.projectPromise) {
          return loaderData.projectPromise.then((p) => p.name ?? 'Project')
        }
        return 'Project'
      },
    },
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

describe('Sidebar, New Project Modal, and Project Overview', () => {
  let projectsStore: ProjectDetails[]

  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSession.mockResolvedValue({
      data: {
        session: { id: 'sess-1' },
        user: { name: 'Operator', email: 'op@mail.local' },
      },
    })

    projectsStore = [{ ...activeProject }, { ...archivedProject }]

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString()
        const method = init?.method ?? 'GET'

        if (url === '/api/projects' && method === 'GET') {
          return new Response(JSON.stringify(projectsStore.filter((p) => p.archivedAt === null)), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        if (url === '/api/projects' && method === 'POST') {
          const body = JSON.parse(init?.body as string) as {
            name: string
            key: string
            emoji?: string
          }
          if (projectsStore.some((p) => p.key === body.key)) {
            return new Response(
              JSON.stringify({ message: `Project key '${body.key}' already in use` }),
              { status: 409, headers: { 'Content-Type': 'application/json' } },
            )
          }
          const created: ProjectDetails = {
            id: 3,
            name: body.name,
            key: body.key,
            emoji: body.emoji ?? '📦',
            overviewMarkdown: '',
            taskSeq: 0,
            archivedAt: null,
            createdAt: '2026-11-12T01:00:00.000Z',
            updatedAt: '2026-11-12T01:00:00.000Z',
            activeTaskCount: 0,
            archivedTaskCount: 0,
          }
          projectsStore.push(created)
          return new Response(JSON.stringify(created), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        if (/^\/api\/projects\/\d+\/tasks$/.test(url) && method === 'GET') {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        const projectMatch = url.match(/^\/api\/projects\/(\d+)$/)
        if (projectMatch) {
          const id = Number(projectMatch[1])
          const idx = projectsStore.findIndex((p) => p.id === id)
          if (idx === -1) {
            return new Response(JSON.stringify({ message: 'Project not found' }), { status: 404 })
          }

          if (method === 'GET') {
            return new Response(JSON.stringify(projectsStore[idx]), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })
          }

          if (method === 'PATCH') {
            const body = JSON.parse(init?.body as string) as {
              name?: string
              emoji?: string
              overviewMarkdown?: string
              archived?: boolean
            }
            const current = projectsStore[idx]
            const updated: ProjectDetails = {
              ...current,
              name: body.name ?? current.name,
              emoji: body.emoji ?? current.emoji,
              overviewMarkdown: body.overviewMarkdown ?? current.overviewMarkdown,
              archivedAt:
                body.archived === true
                  ? '2026-11-12T02:00:00.000Z'
                  : body.archived === false
                    ? null
                    : current.archivedAt,
            }
            projectsStore[idx] = updated
            return new Response(JSON.stringify(updated), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })
          }

          if (method === 'DELETE') {
            projectsStore.splice(idx, 1)
            return new Response(null, { status: 204 })
          }
        }

        return new Response(JSON.stringify({ message: 'Not found' }), { status: 404 })
      }),
    )
  })

  it('renders Tasks & Projects sidebar section with My Focus, active projects, + New project, and Archived', async () => {
    renderProjectApp('/projects/1')

    expect(await screen.findByText('Tasks & Projects')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /my focus/i })).toHaveAttribute('href', '/my-focus')
    expect(screen.getByRole('link', { name: /archived/i })).toHaveAttribute('href', '/archived')
    expect(screen.getByRole('button', { name: /\+ new project/i })).toBeInTheDocument()

    // Active project appears in sidebar, archived project does not
    const sidebarLink = await screen.findByRole('link', { name: /task manager/i })
    expect(sidebarLink).toHaveAttribute('href', '/projects/1')
    expect(screen.queryByRole('link', { name: /legacy tool/i })).not.toBeInTheDocument()
  })

  it('auto-suggests Project Key in New Project modal, stops on manual edit, shows 409 inline, and creates project', async () => {
    renderProjectApp('/projects/1')

    const trigger = await screen.findByRole('button', { name: /\+ new project/i })
    fireEvent.click(trigger)

    const dialog = await screen.findByRole('dialog')
    const nameInput = within(dialog).getByLabelText(/project name/i)
    const keyInput = within(dialog).getByLabelText(/project key/i) as HTMLInputElement

    // Auto-suggests key from name
    fireEvent.change(nameInput, { target: { value: 'Vault Keeper' } })
    expect(keyInput.value).toBe('VK')

    // Manual edit stops auto-suggestion
    fireEvent.change(keyInput, { target: { value: 'TM' } })
    fireEvent.change(nameInput, { target: { value: 'Vault Keeper Two' } })
    expect(keyInput.value).toBe('TM')

    // Submitting duplicate key TM shows 409 error inline
    fireEvent.click(within(dialog).getByRole('button', { name: /create project/i }))
    expect(await within(dialog).findByText(/already in use/i)).toBeInTheDocument()

    // Change to unique key and submit
    fireEvent.change(keyInput, { target: { value: 'VKT' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /create project/i }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    // Navigated to new project workspace
    expect(await screen.findByText('VKT')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Vault Keeper Two' })).toBeInTheDocument()
  })

  it('edits Project name and emoji inline and supports Overview Write/Preview toggle and save', async () => {
    renderProjectApp('/projects/1')

    // Header renders name, emoji, immutable KEY badge, and 4 view tabs
    const nameBtn = await screen.findByRole('button', { name: 'Task Manager' })
    expect(screen.getByText('TM')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Board' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Table' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Milestones' })).toBeInTheDocument()

    // Inline name edit
    fireEvent.click(nameBtn)
    const renameInput = await screen.findByLabelText(/edit project name/i)
    fireEvent.change(renameInput, { target: { value: 'Task Manager Pro' } })
    fireEvent.keyDown(renameInput, { key: 'Enter' })

    expect(await screen.findByRole('button', { name: 'Task Manager Pro' })).toBeInTheDocument()

    // Switch to Overview tab (Radix Tabs activates on mouseDown / pointerDown or click)
    const overviewTab = screen.getByRole('tab', { name: 'Overview' })
    fireEvent.mouseDown(overviewTab)
    fireEvent.click(overviewTab)

    const textarea = (await screen.findByLabelText(/overview markdown/i)) as HTMLTextAreaElement
    expect(textarea.value).toBe('# Architecture\n\n- Item one')

    fireEvent.change(textarea, {
      target: {
        value:
          '# Updated Spec\n\n| Col A | Col B |\n| --- | --- |\n| 1 | 2 |\n\n[Docs](https://example.com)',
      },
    })

    // Save on explicit Save click
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(projectsStore[0].overviewMarkdown).toContain('# Updated Spec')
    })

    // Save on blur
    fireEvent.change(textarea, {
      target: {
        value:
          '# Updated Spec\n\nBlurred save\n\n| Col A | Col B |\n| --- | --- |\n| 1 | 2 |\n\n[Docs](https://example.com)',
      },
    })
    fireEvent.blur(textarea)

    await waitFor(() => {
      expect(projectsStore[0].overviewMarkdown).toContain('Blurred save')
    })

    // Toggle to Preview
    const previewTab = screen.getByRole('tab', { name: /preview/i })
    fireEvent.mouseDown(previewTab)
    fireEvent.click(previewTab)

    expect(await screen.findByRole('heading', { name: 'Updated Spec' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Docs' })).toHaveAttribute(
      'href',
      'https://example.com',
    )
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('shows archived banner with Restore button and disables editing controls when archived', async () => {
    renderProjectApp('/projects/2?tab=overview')

    expect(await screen.findByRole('status')).toHaveTextContent(/archived/i)
    expect(screen.getByRole('heading', { name: 'Legacy Tool' })).toBeInTheDocument()
    expect(screen.getByLabelText(/edit project emoji/i)).toBeDisabled()

    // Clicking Restore unarchives the project
    fireEvent.click(screen.getByRole('button', { name: /restore/i }))

    await waitFor(() => {
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })
    expect(await screen.findByRole('button', { name: 'Legacy Tool' })).toBeInTheDocument()
  })

  it('archives and permanently deletes a project from the actions menu', async () => {
    renderProjectApp('/projects/1')

    const actionsBtn = await screen.findByLabelText(/project actions/i)
    fireEvent.pointerDown(actionsBtn, { button: 0, ctrlKey: false })
    fireEvent.click(actionsBtn)

    const archiveItem = await screen.findByText(/archive project/i)
    fireEvent.click(archiveItem)

    await waitFor(() => {
      expect(
        screen.getAllByRole('status').some((el) => /archived/i.test(el.textContent ?? '')),
      ).toBe(true)
    })
    expect(projectsStore[0].archivedAt).not.toBeNull()

    fireEvent.pointerDown(actionsBtn, { button: 0, ctrlKey: false })
    fireEvent.click(actionsBtn)

    const deleteItem = await screen.findByText(/delete project/i)
    fireEvent.click(deleteItem)
    const confirmDialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /delete project/i }))

    expect(await screen.findByText('Home Page')).toBeInTheDocument()
    expect(projectsStore.some((p) => p.id === 1)).toBe(false)
  })
  it('commits custom emoji only on Apply/Enter, ignores non-emoji text, and resets state across project navigation', async () => {
    projectsStore[1].archivedAt = null
    renderProjectApp('/projects/1?tab=overview')

    // Start inline name edit and switch MarkdownEditor to Preview on project 1
    fireEvent.click(await screen.findByRole('button', { name: 'Task Manager' }))
    expect(screen.getByLabelText(/edit project name/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /preview/i }))

    // Custom emoji input should not fire PATCH on typing non-emoji text
    const fetchSpy = vi.mocked(globalThis.fetch)
    const patchCountBefore = fetchSpy.mock.calls.filter(
      ([, init]) => init?.method === 'PATCH',
    ).length

    fireEvent.click(screen.getByLabelText(/edit project emoji/i))
    const customInput = await screen.findByLabelText(/custom emoji/i)
    fireEvent.change(customInput, { target: { value: 'abc' } })
    fireEvent.keyDown(customInput, { key: 'Enter' })

    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === 'PATCH').length).toBe(
      patchCountBefore,
    )

    // Typing a valid emoji does not PATCH until Apply/Enter
    fireEvent.change(customInput, { target: { value: '🦄' } })
    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === 'PATCH').length).toBe(
      patchCountBefore,
    )

    fireEvent.click(screen.getByRole('button', { name: /^apply$/i }))
    await waitFor(() => {
      expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === 'PATCH').length).toBe(
        patchCountBefore + 1,
      )
    })
    expect(projectsStore[0].emoji).toBe('🦄')

    // Navigate to project 2 via sidebar — inline name edit and Preview mode must reset
    fireEvent.click(await screen.findByRole('link', { name: /legacy tool/i }))
    expect(await screen.findByRole('button', { name: 'Legacy Tool' })).toBeInTheDocument()
    expect(screen.queryByLabelText(/edit project name/i)).not.toBeInTheDocument()
    const overviewTab = screen.getByRole('tab', { name: /overview/i })
    fireEvent.mouseDown(overviewTab)
    fireEvent.click(overviewTab)
    expect(await screen.findByRole('textbox')).toBeInTheDocument()
  })
})
