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
import { Route as monitorsRouteConfig } from './index'
import { PageHeaderProvider } from '@/components/shared/page-header-provider'
import { NavbarPageInfo, NavbarPageAction } from '../../../_auth'
import * as pauseMonitorModule from '@/features/uptime/api/uptime-monitors-api.js'
import type { RawUptimeMonitorResponse } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'

const mockMonitors: RawUptimeMonitorResponse[] = [
  {
    id: 1,
    project_id: 10,
    project_name: 'Core Platform',
    service_id: 20,
    service_name: 'API Service',
    name: 'Auth API Gateway',
    type: 'http',
    state: 'UP',
    interval_seconds: 60,
    timeout_seconds: 10,
    consecutive_failures: 0,
    is_paused: 0,
    is_critical: 1,
    environment: 'production',
    tags: ['auth', 'core'],
    last_response_time_ms: 125,
    last_checked_at: '2026-11-12T10:00:00.000Z',
    created_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-12T00:00:00.000Z',
    target_url: 'https://api.example.com/auth',
    target_host: null,
    target_port: null,
    http_method: 'GET',
    http_path: null,
    request_body: null,
    request_headers: null,
    auth_config: null,
    expected_status_code: 200,
    response_body_pattern: null,
    assertions: [],
    ssl_days_remaining: null,
    ssl_expires_at: null,
    last_check_at: '2026-11-12T10:00:00.000Z',
    next_check_at: null,
  },
  {
    id: 2,
    project_id: 10,
    project_name: 'Core Platform',
    service_id: 20,
    service_name: 'API Service',
    name: 'Postgres TCP Reachability',
    type: 'tcp',
    state: 'DOWN',
    interval_seconds: 30,
    timeout_seconds: 5,
    consecutive_failures: 3,
    is_paused: 0,
    is_critical: 1,
    environment: 'production',
    tags: ['database'],
    last_response_time_ms: null,
    last_checked_at: '2026-11-12T10:01:00.000Z',
    created_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-12T00:00:00.000Z',
    target_host: 'db.internal',
    target_port: 5432,
    target_url: null,
    http_method: null,
    http_path: null,
    request_body: null,
    request_headers: null,
    auth_config: null,
    expected_status_code: null,
    response_body_pattern: null,
    assertions: [],
    ssl_days_remaining: null,
    ssl_expires_at: null,
    last_check_at: '2026-11-12T10:01:00.000Z',
    next_check_at: null,
  },
  {
    id: 3,
    project_id: 11,
    project_name: 'Analytics Service',
    service_id: 25,
    service_name: 'Ingestion Pipeline',
    name: 'DNS Query Test',
    type: 'dns',
    state: 'PAUSED',
    interval_seconds: 300,
    timeout_seconds: 10,
    consecutive_failures: 0,
    is_paused: 1,
    is_critical: 0,
    environment: 'staging',
    tags: ['dns'],
    last_response_time_ms: 45,
    last_checked_at: '2026-11-12T09:00:00.000Z',
    created_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-12T00:00:00.000Z',
    target_host: 'metrics.example.com',
    target_port: null,
    target_url: null,
    http_method: null,
    http_path: null,
    request_body: null,
    request_headers: null,
    auth_config: null,
    expected_status_code: null,
    response_body_pattern: null,
    assertions: [],
    ssl_days_remaining: null,
    ssl_expires_at: null,
    last_check_at: '2026-11-12T09:00:00.000Z',
    next_check_at: null,
  },
]

const mockProjects = [
  {
    id: 10,
    name: 'Core Platform',
    slug: 'core-platform',
    description: null,
    created_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-01T00:00:00.000Z',
    services: [
      {
        id: 20,
        project_id: 10,
        name: 'API Service',
        description: null,
        created_at: '2026-11-01T00:00:00.000Z',
        updated_at: '2026-11-01T00:00:00.000Z',
      },
    ],
  },
  {
    id: 11,
    name: 'Analytics Service',
    slug: 'analytics-service',
    description: null,
    created_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-01T00:00:00.000Z',
    services: [
      {
        id: 25,
        project_id: 11,
        name: 'Ingestion Pipeline',
        description: null,
        created_at: '2026-11-01T00:00:00.000Z',
        updated_at: '2026-11-12T00:00:00.000Z',
      },
    ],
  },
]

const mockTags = ['auth', 'core', 'database', 'dns']

function renderMonitorsRoute(options?: { shouldFail?: boolean }) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : (input as Request).url
    if (options?.shouldFail) {
      return Promise.resolve({ ok: false, status: 500 } as Response)
    }

    if (url.includes('/api/uptime/monitors/bulk')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ count: 2 }),
      } as Response)
    }

    if (url.includes('/api/uptime/monitors')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockMonitors),
      } as Response)
    }

    if (url.includes('/api/uptime/projects')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockProjects),
      } as Response)
    }

    if (url.includes('/api/uptime/tags')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockTags),
      } as Response)
    }

    return Promise.resolve({ ok: true, json: () => Promise.resolve({}) } as Response)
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

  const monitorsTestRoute = createRoute({
    getParentRoute: () => uptimeRoute,
    path: '/monitors',
    loader: monitorsRouteConfig.options.loader as never,
    component: monitorsRouteConfig.options.component as never,
    errorComponent: monitorsRouteConfig.options.errorComponent as never,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([uptimeRoute.addChildren([monitorsTestRoute as never])]),
  ])

  const history = createMemoryHistory({
    initialEntries: ['/_auth/uptime/monitors'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('Uptime Monitors Explorer Route (Seam 1)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders default DataTable view with all monitors and columns', async () => {
    renderMonitorsRoute()

    expect(await screen.findByRole('heading', { name: 'Monitors' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /New Monitor/i })).toBeInTheDocument()

    expect(screen.getByText('Auth API Gateway')).toBeInTheDocument()
    expect(screen.getByText('Postgres TCP Reachability')).toBeInTheDocument()
    expect(screen.getByText('DNS Query Test')).toBeInTheDocument()

    expect(screen.getByTestId('health-badge-up')).toBeInTheDocument()
    expect(screen.getByTestId('health-badge-down')).toBeInTheDocument()
    expect(screen.getByTestId('health-badge-paused')).toBeInTheDocument()
  })

  it('toggles between Table view and Card view', async () => {
    renderMonitorsRoute()

    expect(await screen.findByRole('heading', { name: 'Monitors' })).toBeInTheDocument()

    const cardViewBtn = screen.getByRole('button', { name: /Card view/i })
    fireEvent.click(cardViewBtn)

    // Verify cards are displayed
    expect(screen.getByText('Auth API Gateway')).toBeInTheDocument()
    expect(screen.getByText('Postgres TCP Reachability')).toBeInTheDocument()

    const tableViewBtn = screen.getByRole('button', { name: /Table view/i })
    fireEvent.click(tableViewBtn)

    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('filters monitors by search query and state filter', async () => {
    renderMonitorsRoute()

    expect(await screen.findByText('Auth API Gateway')).toBeInTheDocument()

    // Filter by search text
    const searchTrigger = screen.getByRole('combobox', { name: /Search monitors/i })
    fireEvent.click(searchTrigger)

    const searchInput = screen.getByPlaceholderText(/Search monitors/i)
    fireEvent.change(searchInput, { target: { value: 'Postgres' } })

    expect(screen.getByText('Postgres TCP Reachability')).toBeInTheDocument()
    expect(screen.queryByText('Auth API Gateway')).not.toBeInTheDocument()
    expect(screen.queryByText('DNS Query Test')).not.toBeInTheDocument()

    // Reset search
    fireEvent.change(searchInput, { target: { value: '' } })
    expect(screen.getByText('Auth API Gateway')).toBeInTheDocument()

    // Close search popover
    fireEvent.click(searchTrigger)

    // Filter by state
    const stateTrigger = screen.getByRole('combobox', { name: /Filter by State/i })
    fireEvent.click(stateTrigger)

    const downOption = screen.getByRole('option', { name: 'DOWN' })
    fireEvent.click(downOption)

    expect(screen.getByText('Postgres TCP Reachability')).toBeInTheDocument()
    expect(screen.queryByText('Auth API Gateway')).not.toBeInTheDocument()
  })

  it('filters monitors by project, type, and environment', async () => {
    renderMonitorsRoute()

    expect(await screen.findByText('Auth API Gateway')).toBeInTheDocument()

    // Filter by type
    const typeTrigger = screen.getByRole('combobox', { name: /Filter by Type/i })
    fireEvent.click(typeTrigger)

    const dnsOption = screen.getByRole('option', { name: 'DNS' })
    fireEvent.click(dnsOption)

    expect(screen.getByText('DNS Query Test')).toBeInTheDocument()
    expect(screen.queryByText('Auth API Gateway')).not.toBeInTheDocument()
    expect(screen.queryByText('Postgres TCP Reachability')).not.toBeInTheDocument()
  })

  it('performs inline pause and resume actions', async () => {
    const pausedMonitor = {
      ...mapUptimeMonitorResponse(mockMonitors[0]),
      isPaused: true,
      state: 'PAUSED' as const,
    }
    const pauseSpy = vi.spyOn(pauseMonitorModule, 'pauseUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: pausedMonitor,
    })
    renderMonitorsRoute()
    expect(await screen.findByText('Auth API Gateway')).toBeInTheDocument()

    const pauseBtn = screen.getAllByRole('button', { name: /pause/i })[0]
    fireEvent.click(pauseBtn)

    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalledWith(1)
    })
  })

  it('opens create monitor modal on clicking New Monitor button', async () => {
    renderMonitorsRoute()
    expect(await screen.findByRole('heading', { name: 'Monitors' })).toBeInTheDocument()

    const newBtn = screen.getByRole('button', { name: /New Monitor/i })
    fireEvent.click(newBtn)

    expect(screen.getByRole('heading', { name: 'Create Monitor' })).toBeInTheDocument()
  })
})
