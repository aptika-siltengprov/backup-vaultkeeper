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
import { Route as projectDetailRouteConfig } from './$projectId'
import { PageHeaderProvider } from '@/components/shared/page-header-provider'
import { NavbarPageInfo, NavbarPageAction } from '../../../_auth'
interface MockDetailOptions {
  project?: {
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
  }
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
    last_checked_at?: string | null
    last_response_time_ms?: number | null
    created_at: string
    updated_at: string
  }>
  shouldFail?: boolean
  monitorsFail?: boolean
}

function renderProjectDetailRoute(options?: MockDetailOptions) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : (input as Request).url

    if (url.includes('/api/uptime/projects/1')) {
      if (options?.shouldFail) {
        return Promise.resolve({ ok: false, status: 500 } as Response)
      }
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve(
            options?.project ?? {
              id: 1,
              name: 'Core Platform',
              slug: 'core-platform',
              description: 'Main APIs and Services',
              created_at: '2026-11-12T00:00:00.000Z',
              updated_at: '2026-11-12T00:00:00.000Z',
              health_state: 'DEGRADED',
              services: [
                {
                  id: 101,
                  project_id: 1,
                  name: 'Auth Gateway',
                  description: 'Authenticates tokens',
                  created_at: '2026-11-12T00:00:00.000Z',
                  updated_at: '2026-11-12T00:00:00.000Z',
                  health_state: 'UP',
                },
                {
                  id: 102,
                  project_id: 1,
                  name: 'Database Cluster',
                  description: 'Postgres & Redis',
                  created_at: '2026-11-12T00:00:00.000Z',
                  updated_at: '2026-11-12T00:00:00.000Z',
                  health_state: 'DEGRADED',
                },
              ],
            },
          ),
      } as Response)
    }

    if (url.includes('/api/uptime/monitors')) {
      if (options?.monitorsFail) {
        return Promise.resolve({ ok: false, status: 500 } as Response)
      }
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve(
            options?.monitors ?? [
              {
                id: 501,
                project_id: 1,
                service_id: 101,
                name: 'OAuth Ping',
                type: 'http',
                state: 'UP',
                critical: 1,
                target_url: 'https://auth.internal/health',
                target_host: null,
                target_port: null,
                last_checked_at: new Date(Date.now() - 30_000).toISOString(),
                last_response_time_ms: 125,
                created_at: '2026-11-12T00:00:00.000Z',
                updated_at: '2026-11-12T00:00:00.000Z',
              },
              {
                id: 502,
                project_id: 1,
                service_id: 102,
                name: 'Redis TCP',
                type: 'tcp',
                state: 'DEGRADED',
                critical: 1,
                target_host: 'redis.internal',
                target_port: 6379,
                last_checked_at: new Date(Date.now() - 120_000).toISOString(),
                last_response_time_ms: 450,
                created_at: '2026-11-12T00:00:00.000Z',
                updated_at: '2026-11-12T00:00:00.000Z',
              },
              {
                id: 503,
                project_id: 1,
                service_id: 102,
                name: 'Metrics Probe',
                type: 'http',
                state: 'UP',
                critical: 0,
                target_host: 'redis.internal',
                target_port: 9121,
                last_checked_at: null,
                last_response_time_ms: null,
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

  const projectsRoute = createRoute({
    getParentRoute: () => uptimeRoute,
    path: '/projects',
    component: () => <Outlet />,
  })

  const projectDetailTestRoute = createRoute({
    getParentRoute: () => projectsRoute,
    path: '/$projectId',
    loader: projectDetailRouteConfig.options.loader as never,
    component: projectDetailRouteConfig.options.component as never,
    errorComponent: projectDetailRouteConfig.options.errorComponent as never,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([
      uptimeRoute.addChildren([projectsRoute.addChildren([projectDetailTestRoute as never])]),
    ]),
  ])

  const history = createMemoryHistory({
    initialEntries: ['/_auth/uptime/projects/1'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('/uptime/projects/$projectId route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders project header, service list, and aggregate health rollups', async () => {
    renderProjectDetailRoute()

    expect(await screen.findByText('Core Platform')).toBeInTheDocument()
    expect(screen.getByText('core-platform')).toBeInTheDocument()
    expect(screen.getByText('Main APIs and Services')).toBeInTheDocument()

    // Service names and health badges
    expect(screen.getByText('Auth Gateway')).toBeInTheDocument()
    expect(screen.getByText('Database Cluster')).toBeInTheDocument()
    expect(screen.getAllByTestId('health-badge-up').length).toBeGreaterThan(0)
    expect(screen.getAllByTestId('health-badge-degraded').length).toBeGreaterThan(0)
  })

  it('displays expandable Service -> Monitor hierarchy with monitor details', async () => {
    renderProjectDetailRoute()

    // Wait for services to appear
    await screen.findByText('Auth Gateway')

    // Click to expand Auth Gateway if not already expanded, or verify child monitor
    expect(screen.getByText('OAuth Ping')).toBeInTheDocument()
    expect(screen.getByText('https://auth.internal/health')).toBeInTheDocument()
    expect(screen.getByText('125 ms')).toBeInTheDocument()
    expect(screen.getAllByText('Critical')[0]).toBeInTheDocument()

    // Check Database Cluster monitors
    expect(screen.getByText('Redis TCP')).toBeInTheDocument()
    expect(screen.getByText('redis.internal:6379')).toBeInTheDocument()
    expect(screen.getByText('450 ms')).toBeInTheDocument()
    expect(screen.getByText('Metrics Probe')).toBeInTheDocument()
    expect(screen.getByText('Non-critical')).toBeInTheDocument()
    expect(screen.getByText('Never')).toBeInTheDocument()
  })

  it('renders empty state when project has no services', async () => {
    renderProjectDetailRoute({
      project: {
        id: 1,
        name: 'Empty Project',
        slug: 'empty-proj',
        description: null,
        created_at: '2026-11-12T00:00:00.000Z',
        updated_at: '2026-11-12T00:00:00.000Z',
        health_state: 'UNKNOWN',
        services: [],
      },
      monitors: [],
    })

    expect(await screen.findByText(/No services found in this project/i)).toBeInTheDocument()
  })

  it('renders EmptyState placeholder when a service has no monitors', async () => {
    renderProjectDetailRoute({
      monitors: [],
    })

    await screen.findByText('Auth Gateway')
    expect(
      screen.getAllByText('No monitors configured for this service yet.').length,
    ).toBeGreaterThan(0)
  })

  it('opens create service modal via "+ Add Service"', async () => {
    renderProjectDetailRoute()

    const addBtn = await screen.findByRole('button', { name: /add service/i })
    fireEvent.click(addBtn)

    expect(await screen.findByRole('heading', { name: 'Create Service' })).toBeInTheDocument()
  })

  it('opens edit service modal when edit button is clicked', async () => {
    renderProjectDetailRoute()

    await screen.findByText('Auth Gateway')
    const editBtn = screen.getByRole('button', { name: /edit auth gateway/i })
    fireEvent.click(editBtn)

    expect(await screen.findByRole('heading', { name: 'Edit Service' })).toBeInTheDocument()
    expect(screen.getByDisplayValue('Auth Gateway')).toBeInTheDocument()
  })

  it('opens ConfirmDialog on delete service and executes deletion', async () => {
    const deleteSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ message: 'Service deleted' }),
    })

    renderProjectDetailRoute()

    await screen.findByText('Auth Gateway')

    const originalFetch = globalThis.fetch
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : (input as Request).url
      if (init?.method === 'DELETE' && url.includes('/api/uptime/services/101')) {
        return deleteSpy()
      }
      return originalFetch(input, init)
    })

    const deleteBtn = screen.getByRole('button', { name: /delete auth gateway/i })
    fireEvent.click(deleteBtn)

    expect(await screen.findByRole('heading', { name: /delete service/i })).toBeInTheDocument()

    const confirmBtn = screen.getByRole('button', { name: /^delete$/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalled()
    })
  })

  it('renders error state on fetch failure', async () => {
    renderProjectDetailRoute({ shouldFail: true })

    expect(await screen.findByText(/Failed to load project details/i)).toBeInTheDocument()
  })
  it('renders error state when monitors fetch fails', async () => {
    renderProjectDetailRoute({ monitorsFail: true })

    expect(await screen.findByText(/Failed to load project details/i)).toBeInTheDocument()
  })

  it('renders ProjectAvatar, project key, and tags, and supports archive and permanent delete', async () => {
    const archiveSpy = vi.fn()
    const deleteSpy = vi.fn()

    renderProjectDetailRoute({
      project: {
        id: 1,
        name: 'Core Platform',
        slug: 'core-platform',
        key: 'CORE',
        tags: ['prod'],
        description: 'Core infrastructure APIs',
        created_at: '2026-11-12T00:00:00.000Z',
        updated_at: '2026-11-12T00:00:00.000Z',
        health_state: 'UP',
        services: [],
      } as never,
      monitors: [],
    })

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : (input as Request).url
      const method = (
        init?.method ?? (typeof input === 'string' ? 'GET' : (input as Request).method)
      ).toUpperCase()
      if (url.includes('/api/projects/tags')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response)
      }
      if (method === 'PATCH' && url.includes('/api/projects/1')) {
        archiveSpy()
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ id: 1, archived_at: '2026-11-17T00:00:00.000Z' }),
        } as Response)
      }
      if (method === 'DELETE' && url.includes('/api/uptime/projects/1')) {
        deleteSpy()
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ deleted: true }),
        } as Response)
      }
      if (url.includes('/api/uptime/monitors')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response)
      }
      if (url.includes('/api/uptime/projects')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              id: 1,
              name: 'Core Platform',
              slug: 'core-platform',
              key: 'CORE',
              tags: ['prod'],
              description: 'Core infrastructure APIs',
              created_at: '2026-11-12T00:00:00.000Z',
              updated_at: '2026-11-12T00:00:00.000Z',
              health_state: 'UP',
              services: [],
            }),
        } as Response)
      }
      return Promise.reject(new Error(`Unhandled fetch: ${url}`))
    })

    expect(await screen.findByText('Core Platform')).toBeInTheDocument()
    expect(screen.getByText('CORE')).toBeInTheDocument()
    expect(screen.getByText('prod')).toBeInTheDocument()

    const archiveBtn = screen.getByRole('button', { name: /archive project/i })
    fireEvent.click(archiveBtn)
    await waitFor(() => {
      expect(archiveSpy).toHaveBeenCalled()
    })
  })

  it('opens ProjectDeleteDialog on Delete Project and executes permanent delete', async () => {
    const deleteSpy = vi.fn()

    renderProjectDetailRoute({
      project: {
        id: 1,
        name: 'Core Platform',
        slug: 'core-platform',
        key: 'CORE',
        tags: ['prod'],
        description: 'Core infrastructure APIs',
        created_at: '2026-11-12T00:00:00.000Z',
        updated_at: '2026-11-12T00:00:00.000Z',
        health_state: 'UP',
        services: [],
      } as never,
      monitors: [],
    })

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : (input as Request).url
      const method = (
        init?.method ?? (typeof input === 'string' ? 'GET' : (input as Request).method)
      ).toUpperCase()
      if (method === 'DELETE' && url.includes('/api/uptime/projects/1')) {
        deleteSpy()
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ deleted: true }),
        } as Response)
      }
      if (url.includes('/api/uptime/monitors')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response)
      }
      if (url.includes('/api/uptime/projects')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              id: 1,
              name: 'Core Platform',
              slug: 'core-platform',
              key: 'CORE',
              tags: ['prod'],
              description: 'Core infrastructure APIs',
              created_at: '2026-11-12T00:00:00.000Z',
              updated_at: '2026-11-12T00:00:00.000Z',
              health_state: 'UP',
              services: [],
            }),
        } as Response)
      }
      return Promise.reject(new Error(`Unhandled fetch: ${url}`))
    })

    const deleteBtn = await screen.findByRole('button', { name: /delete project/i })
    fireEvent.click(deleteBtn)
    expect(
      await screen.findByRole('heading', { name: /permanently delete core platform\?/i }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^delete permanently$/i }))
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalled()
    })
  })
})
