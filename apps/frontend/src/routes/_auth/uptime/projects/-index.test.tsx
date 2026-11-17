import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route as projectsRouteConfig } from './index'
import { PageHeaderProvider } from '@/components/shared/page-header-provider'
import { NavbarPageInfo, NavbarPageAction } from '../../../_auth'
interface MockDataOptions {
  projects?: Array<{
    id: number
    name: string
    slug: string
    description: string | null
    created_at: string
    updated_at: string
    health_state?: string
    services?: Array<{
      id: number
      project_id: number
      name: string
      slug: string
      description: string | null
      created_at: string
      updated_at: string
      health_state?: string
      monitors_count?: number
    }>
    services_count?: number
    monitors_count?: number
  }>
  monitors?: Array<{
    id: number
    project_id: number
    service_id: number
    name: string
    type: string
    state: string
    critical: number
    target_host: string
    target_port: number | null
    created_at: string
    updated_at: string
  }>
  shouldFail?: boolean
  onArchive?: () => void
  onDelete?: () => void
}

function renderProjectsRoute(options?: MockDataOptions) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = typeof input === 'string' ? input : (input as Request).url
    const method = (
      init?.method ?? (typeof input === 'string' ? 'GET' : (input as Request).method)
    ).toUpperCase()
    if (url.includes('/api/projects/tags')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve([]),
      } as Response)
    }
    if (method === 'PATCH' && url.includes('/api/projects/1')) {
      options?.onArchive?.()
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ id: 1, archived_at: '2026-11-17T00:00:00.000Z' }),
      } as Response)
    }
    if (method === 'DELETE' && url.includes('/api/uptime/projects/1')) {
      options?.onDelete?.()
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ deleted: true }),
      } as Response)
    }
    if (url.includes('/api/uptime/projects')) {
      if (options?.shouldFail) {
        return Promise.resolve({ ok: false, status: 500 } as Response)
      }
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve(
            options?.projects ?? [
              {
                id: 1,
                name: 'Core Platform',
                slug: 'core-platform',
                description: 'Core infrastructure APIs',
                created_at: '2026-11-12T00:00:00.000Z',
                updated_at: '2026-11-12T00:00:00.000Z',
                health_state: 'UP',
                services_count: 2,
                monitors_count: 5,
              },
              {
                id: 2,
                name: 'Analytics Service',
                slug: 'analytics-svc',
                description: null,
                created_at: '2026-11-12T00:00:00.000Z',
                updated_at: '2026-11-12T00:00:00.000Z',
                health_state: 'DEGRADED',
                services_count: 1,
                monitors_count: 2,
              },
            ],
          ),
      } as Response)
    }

    if (url.includes('/api/uptime/monitors')) {
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve(
            options?.monitors ?? [
              {
                id: 10,
                project_id: 1,
                service_id: 100,
                name: 'Ping',
                type: 'http',
                state: 'UP',
                critical: 1,
                target_host: 'api.local',
                target_port: 80,
                created_at: '2026-11-12T00:00:00.000Z',
                updated_at: '2026-11-12T00:00:00.000Z',
              },
            ],
          ),
      } as Response)
    }

    return Promise.reject(new Error(`Unhandled fetch: ${url}`))
  })

  const rootRoute = createRootRoute({
    component: () => (
      <div>
        <Outlet />
      </div>
    ),
  })

  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/_auth',
    component: () => (
      <PageHeaderProvider>
        <header>
          <NavbarPageInfo />
          <NavbarPageAction />
        </header>
        <Outlet />
      </PageHeaderProvider>
    ),
  })

  const uptimeRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/uptime',
    component: () => <Outlet />,
  })

  const projectsTestRoute = createRoute({
    getParentRoute: () => uptimeRoute,
    path: '/projects',
    loader: projectsRouteConfig.options.loader as never,
    component: projectsRouteConfig.options.component as never,
    errorComponent: projectsRouteConfig.options.errorComponent as never,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([uptimeRoute.addChildren([projectsTestRoute as never])]),
  ])

  const history = createMemoryHistory({
    initialEntries: ['/_auth/uptime/projects'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('/uptime/projects route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders all projects with health badges, service and monitor counts', async () => {
    renderProjectsRoute()

    expect(await screen.findByText('Core Platform')).toBeInTheDocument()
    expect(screen.getByText('core-platform')).toBeInTheDocument()
    expect(screen.getByText('Core infrastructure APIs')).toBeInTheDocument()
    expect(screen.getByText('Analytics Service')).toBeInTheDocument()

    // Health badges
    expect(screen.getByTestId('health-badge-up')).toBeInTheDocument()
    expect(screen.getByTestId('health-badge-degraded')).toBeInTheDocument()

    // Counts
    expect(screen.getByText(/2 services/i)).toBeInTheDocument()
    expect(screen.getByText(/5 monitors/i)).toBeInTheDocument()
  })

  it('renders empty state when no projects exist', async () => {
    renderProjectsRoute({ projects: [], monitors: [] })

    expect(await screen.findByText(/No projects found/i)).toBeInTheDocument()
  })

  it('opens create modal when "+ New Project" is clicked', async () => {
    renderProjectsRoute()

    const newBtn = await screen.findByRole('button', { name: /new project/i })
    fireEvent.click(newBtn)

    expect(await screen.findByRole('heading', { name: 'New Project' })).toBeInTheDocument()
  })

  it('opens edit modal when edit button is clicked', async () => {
    renderProjectsRoute()

    await screen.findByText('Core Platform')
    const editBtn = screen.getByRole('button', { name: /edit core platform/i })
    fireEvent.click(editBtn)

    expect(await screen.findByRole('heading', { name: 'Edit Project' })).toBeInTheDocument()
    expect(screen.getByDisplayValue('Core Platform')).toBeInTheDocument()
  })

  it('opens ConfirmDialog on delete and handles deletion', async () => {
    const deleteSpy = vi.fn()

    renderProjectsRoute({ onDelete: deleteSpy })

    await screen.findByText('Core Platform')

    const deleteBtn = screen.getByRole('button', { name: /delete core platform/i })
    fireEvent.click(deleteBtn)

    expect(
      await screen.findByRole('heading', { name: /permanently delete core platform\?/i }),
    ).toBeInTheDocument()

    const confirmBtn = screen.getByRole('button', { name: /^delete permanently$/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalled()
    })
  })

  it('renders error state on fetch failure', async () => {
    renderProjectsRoute({ shouldFail: true })

    expect(await screen.findByText(/Failed to load uptime projects/i)).toBeInTheDocument()
  })

  it('renders ProjectAvatar, project key, and tags, and archives a project', async () => {
    const archiveSpy = vi.fn()

    renderProjectsRoute({
      onArchive: archiveSpy,
      projects: [
        {
          id: 1,
          name: 'Core Platform',
          slug: 'core-platform',
          key: 'CORE',
          tags: ['prod', 'api'],
          description: 'Core infrastructure APIs',
          created_at: '2026-11-12T00:00:00.000Z',
          updated_at: '2026-11-12T00:00:00.000Z',
          health_state: 'UP',
          services_count: 2,
          monitors_count: 5,
        } as never,
      ],
    })

    expect(await screen.findByText('Core Platform')).toBeInTheDocument()
    expect(screen.getByText('CORE')).toBeInTheDocument()
    expect(screen.getByText('prod')).toBeInTheDocument()
    expect(screen.getByText('api')).toBeInTheDocument()

    const archiveBtn = screen.getByRole('button', { name: /archive core platform/i })
    fireEvent.click(archiveBtn)

    await waitFor(() => {
      expect(archiveSpy).toHaveBeenCalled()
    })
  })
})
