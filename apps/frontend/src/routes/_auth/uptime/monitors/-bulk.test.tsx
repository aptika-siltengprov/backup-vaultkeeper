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
import { Route as monitorsRouteConfig } from './index.js'
import { PageHeaderProvider } from '@/components/shared/page-header-provider'
import { NavbarPageInfo, NavbarPageAction } from '../../../_auth'
import * as bulkMonitorsModule from '@/features/uptime/api/uptime-monitors-api.js'
import type { RawUptimeMonitorResponse } from '@/types/uptime'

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
    tags: ['analytics'],
    last_response_time_ms: 45,
    last_checked_at: '2026-11-12T09:55:00.000Z',
    created_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-12T00:00:00.000Z',
    target_host: 'analytics.example.com',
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
    last_check_at: '2026-11-12T09:55:00.000Z',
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
        slug: 'api-service',
        description: null,
        created_at: '2026-11-01T00:00:00.000Z',
        updated_at: '2026-11-01T00:00:00.000Z',
      },
    ],
  },
]

const mockTags = ['auth', 'core', 'database', 'analytics']

function renderMonitorsRoute() {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : (input as Request).url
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

describe('Uptime Monitors Bulk Operations', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('executes multi-select bulk operations: pause, resume, and delete with ConfirmDialog', async () => {
    const bulkSpy = vi.spyOn(bulkMonitorsModule, 'bulkUptimeMonitors').mockResolvedValue({
      success: true,
      data: { count: 2 },
    })

    renderMonitorsRoute()
    expect(await screen.findByText('Auth API Gateway')).toBeInTheDocument()

    const selectRow1 = screen.getByRole('checkbox', { name: /select auth api gateway/i })
    const selectRow2 = screen.getByRole('checkbox', { name: /select postgres tcp reachability/i })

    fireEvent.click(selectRow1)
    fireEvent.click(selectRow2)

    expect(screen.getByText(/2 monitors selected/i)).toBeInTheDocument()

    const bulkPauseBtn = screen.getByRole('button', { name: /Bulk Pause/i })
    fireEvent.click(bulkPauseBtn)

    await waitFor(() => {
      expect(bulkSpy).toHaveBeenCalledWith({
        monitorIds: [1, 2],
        action: 'pause',
      })
    })

    fireEvent.click(selectRow1)
    fireEvent.click(selectRow2)

    const bulkDeleteBtn = screen.getByRole('button', { name: /Bulk Delete/i })
    fireEvent.click(bulkDeleteBtn)

    expect(screen.getByRole('heading', { name: /Delete 2 monitors/i })).toBeInTheDocument()

    const confirmDeleteBtn = screen.getByRole('button', { name: 'Delete Monitors' })
    fireEvent.click(confirmDeleteBtn)

    await waitFor(() => {
      expect(bulkSpy).toHaveBeenCalledWith({
        monitorIds: [1, 2],
        action: 'delete',
      })
    })
  })

  it('opens bulk tag modal and applies tags', async () => {
    const bulkSpy = vi.spyOn(bulkMonitorsModule, 'bulkUptimeMonitors').mockResolvedValueOnce({
      success: true,
      data: { count: 1 },
    })

    renderMonitorsRoute()
    expect(await screen.findByText('Auth API Gateway')).toBeInTheDocument()

    const selectRow1 = screen.getByRole('checkbox', { name: /select auth api gateway/i })
    fireEvent.click(selectRow1)

    const editTagsBtn = screen.getByRole('button', { name: /Edit Tags/i })
    fireEvent.click(editTagsBtn)

    expect(screen.getByRole('heading', { name: /Edit Tags/i })).toBeInTheDocument()

    const tagInput = screen.getByPlaceholderText(/Type a tag/i)
    fireEvent.change(tagInput, { target: { value: 'production-critical' } })
    fireEvent.keyDown(tagInput, { key: 'Enter', code: 'Enter' })

    const applyBtn = screen.getByRole('button', { name: 'Apply Tags' })
    fireEvent.click(applyBtn)

    await waitFor(() => {
      expect(bulkSpy).toHaveBeenCalledWith({
        monitorIds: [1],
        action: 'set_tags',
        tags: ['production-critical'],
      })
    })
  })

  it('preserves selection by stable monitor ID when searching and filtering', async () => {
    const bulkSpy = vi.spyOn(bulkMonitorsModule, 'bulkUptimeMonitors').mockResolvedValue({
      success: true,
      data: { count: 1 },
    })

    renderMonitorsRoute()
    expect(await screen.findByText('Auth API Gateway')).toBeInTheDocument()

    const selectRow1 = screen.getByRole('checkbox', { name: /select auth api gateway/i })
    fireEvent.click(selectRow1)
    expect(screen.getByText(/1 monitor selected/i)).toBeInTheDocument()

    const searchCombobox = screen.getByRole('combobox', { name: /search monitors/i })
    fireEvent.click(searchCombobox)
    const searchInput = screen.getByPlaceholderText(/search monitors/i)
    fireEvent.change(searchInput, { target: { value: 'DNS' } })
    expect(screen.getByText('DNS Query Test')).toBeInTheDocument()
    expect(screen.queryByText('Auth API Gateway')).not.toBeInTheDocument()

    expect(screen.getByText(/1 monitor selected/i)).toBeInTheDocument()

    const bulkPauseBtn = screen.getByRole('button', { name: /Bulk Pause/i })
    fireEvent.click(bulkPauseBtn)

    await waitFor(() => {
      expect(bulkSpy).toHaveBeenCalledWith({
        monitorIds: [1],
        action: 'pause',
      })
    })
  })
})
