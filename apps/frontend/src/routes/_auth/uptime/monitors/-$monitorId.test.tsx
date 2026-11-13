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
import * as pauseMonitorModule from '@/features/uptime/api/uptime-monitors-api.js'
import type { UptimeMonitor } from '@/types/uptime'
import { Route as monitorDetailRouteConfig } from './$monitorId'
import { PageHeaderProvider } from '@/components/shared/page-header-provider'
import { NavbarPageInfo, NavbarPageAction } from '../../../_auth'
const mockMonitor = {
  id: 10,
  project_id: 1,
  project_name: 'Production',
  service_id: 2,
  service_name: 'Backend API',
  name: 'Primary API Gateway',
  type: 'http',
  state: 'UP',
  critical: 1,
  environment: 'Production',
  interval_seconds: 60,
  timeout_ms: 10000,
  retry_attempts: 1,
  retry_interval_ms: 5000,
  failure_threshold: 2,
  degraded_threshold_ms: 1000,
  incident_on_degraded: 0,
  target_url: 'https://api.example.com/health',
  target_host: 'api.example.com',
  target_port: 443,
  http_method: 'GET',
  http_headers: { 'X-Probe': 'Vaultkeeper' },
  http_body: null,
  http_body_type: 'none',
  http_accepted_status_codes: '200-299',
  http_follow_redirects: 1,
  http_max_redirects: 10,
  http_verify_tls: 1,
  auth_type: 'none',
  auth_config: null,
  assertions: [
    { type: 'status_code', value: '200' },
    { type: 'keyword_present', value: 'OK' },
  ],
  dns_record_type: 'A',
  dns_expected_value: null,
  ssl_warn_days: 14,
  consecutive_failures: 0,
  last_checked_at: '2026-11-12T10:00:00.000Z',
  last_response_time_ms: 125.4,
  ssl_expires_at: '2027-01-01T00:00:00.000Z',
  ssl_days_remaining: 50,
  tags: ['critical', 'api'],
  created_at: '2026-11-01T00:00:00.000Z',
  updated_at: '2026-11-12T10:00:00.000Z',
}

const mockMetrics = {
  monitor_id: 10,
  availability: {
    uptime_24h: 99.8,
    uptime_7d: 99.5,
    uptime_30d: 99.1,
    uptime_1y: 98.7,
  },
  latency: {
    current: 125.4,
    avg: 130.2,
    min: 45.0,
    max: 450.0,
    p95: 210.0,
  },
  raw_checks: [
    {
      id: 1001,
      monitor_id: 10,
      state: 'UP',
      status_code: 200,
      response_time_ms: 125.4,
      dns_time_ms: 12.3,
      tcp_time_ms: 25.1,
      tls_time_ms: 38.0,
      ttfb_ms: 45.0,
      response_size_bytes: 1024,
      assertions_result: [
        { type: 'status_code', passed: true, message: 'Status code 200 matches 200' },
        { type: 'keyword_present', passed: true, message: 'Body contains OK' },
      ],
      error_message: null,
      checked_at: '2026-11-12T10:00:00.000Z',
    },
    {
      id: 1000,
      monitor_id: 10,
      state: 'DOWN',
      status_code: 503,
      response_time_ms: 502.1,
      dns_time_ms: 10.0,
      tcp_time_ms: 20.0,
      tls_time_ms: null,
      ttfb_ms: null,
      response_size_bytes: null,
      assertions_result: [
        { type: 'status_code', passed: false, message: 'Status code 503 does not match 200' },
      ],
      error_message: 'Service Unavailable',
      checked_at: '2026-11-12T09:59:00.000Z',
    },
  ],
  hourly_rollups: [
    {
      monitor_id: 10,
      hour_bucket: '2026-11-12T09:00:00.000Z',
      total_checks: 60,
      up_checks: 59,
      degraded_checks: 0,
      down_checks: 1,
      uptime_pct: 98.33,
      min_response_ms: 45.0,
      max_response_ms: 502.1,
      avg_response_ms: 130.2,
      p95_response_ms: 210.0,
    },
  ],
}

const mockIncidents = [
  {
    id: 501,
    monitor_id: 10,
    monitor_name: 'Primary API Gateway',
    title: 'Gateway timeout outage',
    severity: 'down',
    status: 'resolved',
    source: 'auto',
    started_at: '2026-11-11T12:00:00.000Z',
    resolved_at: '2026-11-11T12:15:00.000Z',
    duration_seconds: 900,
  },
]

function renderMonitorDetailRoute(options?: {
  monitor?: typeof mockMonitor
  metrics?: typeof mockMetrics
  incidents?: typeof mockIncidents
  shouldFail?: boolean
}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : (input as Request).url

    if (url.includes('/api/uptime/monitors/10/metrics')) {
      if (options?.shouldFail) {
        return Promise.resolve({ ok: false, status: 500 } as Response)
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(options?.metrics ?? mockMetrics),
      } as Response)
    }

    if (url.includes('/api/uptime/monitors/10')) {
      if (options?.shouldFail) {
        return Promise.resolve({ ok: false, status: 500 } as Response)
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(options?.monitor ?? mockMonitor),
      } as Response)
    }

    if (url.includes('/api/uptime/incidents')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(options?.incidents ?? mockIncidents),
      } as Response)
    }

    if (url.includes('/api/uptime/projects')) {
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              id: 1,
              name: 'Production',
              slug: 'production',
              services: [{ id: 2, name: 'Backend API' }],
            },
          ]),
      } as Response)
    }

    return Promise.reject(new Error(`Unhandled mock url: ${url}`))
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

  const monitorsRoute = createRoute({
    getParentRoute: () => uptimeRoute,
    path: '/monitors',
    component: () => <Outlet />,
  })

  const detailRoute = createRoute({
    getParentRoute: () => monitorsRoute,
    path: '/$monitorId',
    loader: monitorDetailRouteConfig.options.loader as never,
    component: monitorDetailRouteConfig.options.component as never,
    errorComponent: monitorDetailRouteConfig.options.errorComponent as never,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([
      uptimeRoute.addChildren([monitorsRoute.addChildren([detailRoute as never])]),
    ]),
  ])
  const history = createMemoryHistory({ initialEntries: ['/_auth/uptime/monitors/10'] })
  const router = createRouter({ routeTree, history })

  return render(<RouterProvider router={router} />)
}
describe('Monitor Detail Route (/uptime/monitors/$monitorId)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders monitor header, state, target URL, and availability percentages', async () => {
    renderMonitorDetailRoute()

    await waitFor(() => {
      expect(screen.getByText('Primary API Gateway')).toBeInTheDocument()
    })

    // State badge
    expect(screen.getAllByText('UP')[0]).toBeInTheDocument()

    // Target info
    expect(screen.getAllByText('https://api.example.com/health').length).toBeGreaterThan(0)
    // Availability window stats
    expect(screen.getByText('99.8%')).toBeInTheDocument()
    expect(screen.getByText('99.5%')).toBeInTheDocument()
    expect(screen.getByText('99.1%')).toBeInTheDocument()
    expect(screen.getByText('98.7%')).toBeInTheDocument()
  })

  it('renders latency cards with current, avg, min, max, and P95 stats', async () => {
    renderMonitorDetailRoute()

    await waitFor(() => {
      expect(screen.getByText('Primary API Gateway')).toBeInTheDocument()
    })

    // Current, avg, min, max, p95
    expect(screen.getAllByText('125.4 ms').length).toBeGreaterThan(0)
    expect(screen.getByText('130.2 ms')).toBeInTheDocument()
    expect(screen.getByText('45 ms')).toBeInTheDocument()
    expect(screen.getByText('450 ms')).toBeInTheDocument()
    expect(screen.getByText('210 ms')).toBeInTheDocument()
  })

  it('renders SSL expiry status when applicable', async () => {
    renderMonitorDetailRoute()

    await waitFor(() => {
      expect(screen.getByText('Primary API Gateway')).toBeInTheDocument()
    })

    expect(screen.getByText(/50 days remaining/i)).toBeInTheDocument()
  })

  it('renders recent check cycle rows and toggles expandable assertion results', async () => {
    renderMonitorDetailRoute()

    await waitFor(() => {
      expect(screen.getByText('Primary API Gateway')).toBeInTheDocument()
    })

    // Recent check rows status codes
    expect(screen.getByText('200')).toBeInTheDocument()
    expect(screen.getByText('503')).toBeInTheDocument()
    expect(screen.getByText('Service Unavailable')).toBeInTheDocument()

    // Click to expand assertion details
    const expandButtons = screen.getAllByRole('button', {
      name: /view assertions|expand assertions/i,
    })
    expect(expandButtons.length).toBeGreaterThan(0)
    fireEvent.click(expandButtons[0])

    await waitFor(() => {
      expect(screen.getByText('Status code 200 matches 200')).toBeInTheDocument()
    })
  })

  it('renders monitor-scoped incident history', async () => {
    renderMonitorDetailRoute()

    await waitFor(() => {
      expect(screen.getByText('Primary API Gateway')).toBeInTheDocument()
    })

    expect(screen.getByText('Gateway timeout outage')).toBeInTheDocument()
    expect(screen.getByText('15m')).toBeInTheDocument()
  })

  it('allows pausing and resuming monitor', async () => {
    const pauseSpy = vi.spyOn(pauseMonitorModule, 'pauseUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: { ...mockMonitor, state: 'PAUSED', isPaused: true } as unknown as UptimeMonitor,
    })

    renderMonitorDetailRoute()

    await waitFor(() => {
      expect(screen.getByText('Primary API Gateway')).toBeInTheDocument()
    })

    const pauseButton = screen.getByRole('button', { name: /pause monitor/i })
    fireEvent.click(pauseButton)

    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalledWith(10)
    })
  })

  it('renders error state on fetch failure', async () => {
    renderMonitorDetailRoute({ shouldFail: true })

    await waitFor(() => {
      expect(screen.getByText(/failed to load monitor details/i)).toBeInTheDocument()
    })
  })
})
