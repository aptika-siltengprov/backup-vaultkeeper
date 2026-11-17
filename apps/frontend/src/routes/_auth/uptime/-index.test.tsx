import type { UptimeOverview } from '@/types/uptime'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route as uptimeOverviewRouteConfig } from './index'
import { PageHeaderProvider } from '@/components/shared/page-header-provider'
import { NavbarPageInfo, NavbarPageAction } from '../../_auth'
const mockOverview: UptimeOverview = {
  fleetCounts: {
    up: 10,
    degraded: 2,
    down: 1,
    unknown: 0,
    paused: 3,
    total: 16,
  },
  fleetUptimePct: 99.85,
  projectSummaries: [
    {
      id: 1,
      name: 'Core API',
      slug: 'core-api',
      healthState: 'UP',
      totalMonitors: 5,
    },
    {
      id: 2,
      name: 'Frontend Web',
      slug: 'frontend-web',
      healthState: 'DEGRADED',
      totalMonitors: 3,
    },
  ],
  activeIncidents: [
    {
      id: 101,
      monitorId: 12,
      monitorName: 'Auth Health',
      cause: 'Timeout 5000ms',
      status: 'investigating',
      startedAt: '2026-11-12T10:00:00.000Z',
      acknowledgedAt: null,
      resolvedAt: null,
      durationSeconds: 3600,
    },
  ],
  recentRecoveries: [
    {
      id: 100,
      monitorId: 11,
      monitorName: 'Billing DB',
      cause: 'Connection refused',
      status: 'resolved',
      startedAt: '2026-11-12T08:00:00.000Z',
      acknowledgedAt: null,
      resolvedAt: '2026-11-12T09:00:00.000Z',
      durationSeconds: 3600,
    },
  ],
  sslWarnings: [
    {
      monitorId: 15,
      monitorName: 'Main Portal',
      targetHost: 'example.com',
      targetPort: 443,
      sslDaysRemaining: 5,
      sslExpiresAt: '2026-11-17T00:00:00.000Z',
    },
  ],
  responseTimeTrends: [
    {
      hourBucket: '2026-11-12T10:00:00.000Z',
      avgResponseMs: 142.5,
    },
    {
      hourBucket: '2026-11-12T11:00:00.000Z',
      avgResponseMs: 156.0,
    },
  ],
  selfMonitoring: {
    scheduler: {
      healthy: true,
      heartbeatAgeSeconds: 4,
      lastHeartbeatAt: '2026-11-12T12:00:00.000Z',
      lastExecutionAt: '2026-11-12T12:00:00.000Z',
    },
    worker: {
      healthy: true,
      heartbeatAgeSeconds: 2,
      lastHeartbeatAt: '2026-11-12T12:00:02.000Z',
      lastExecutionAt: '2026-11-12T12:00:02.000Z',
    },
    queueDepth: 0,
    maxQueueDelaySeconds: 0,
    lastExecutionTimestamp: '2026-11-12T12:00:02.000Z',
  },
}

function renderUptimeOverviewRoute(options?: {
  overviewData?: UptimeOverview
  shouldFail?: boolean
  delay?: number
}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string' && input.includes('/api/uptime/overview')) {
      return new Promise((resolve) => {
        setTimeout(() => {
          if (options?.shouldFail) {
            resolve({
              ok: false,
              status: 500,
            } as Response)
          } else {
            resolve({
              ok: true,
              json: () =>
                Promise.resolve({
                  fleet_counts: options?.overviewData?.fleetCounts ?? mockOverview.fleetCounts,
                  fleet_uptime_pct:
                    options?.overviewData?.fleetUptimePct ?? mockOverview.fleetUptimePct,
                  project_summaries: (
                    options?.overviewData?.projectSummaries ?? mockOverview.projectSummaries
                  ).map((p) => ({
                    id: p.id,
                    name: p.name,
                    slug: p.slug,
                    health_state: p.healthState,
                    total_monitors: p.totalMonitors,
                  })),
                  active_incidents: (
                    options?.overviewData?.activeIncidents ?? mockOverview.activeIncidents
                  ).map((i) => ({
                    id: i.id,
                    monitor_id: i.monitorId,
                    monitor_name: i.monitorName,
                    cause: i.cause,
                    status: i.status,
                    started_at: i.startedAt,
                    acknowledged_at: i.acknowledgedAt,
                    resolved_at: i.resolvedAt,
                    duration_seconds: i.durationSeconds,
                  })),
                  recent_recoveries: (
                    options?.overviewData?.recentRecoveries ?? mockOverview.recentRecoveries
                  ).map((i) => ({
                    id: i.id,
                    monitor_id: i.monitorId,
                    monitor_name: i.monitorName,
                    cause: i.cause,
                    status: i.status,
                    started_at: i.startedAt,
                    acknowledged_at: i.acknowledgedAt,
                    resolved_at: i.resolvedAt,
                    duration_seconds: i.durationSeconds,
                  })),
                  ssl_warnings: (
                    options?.overviewData?.sslWarnings ?? mockOverview.sslWarnings
                  ).map((w) => ({
                    monitor_id: w.monitorId,
                    monitor_name: w.monitorName,
                    target_host: w.targetHost,
                    target_port: w.targetPort,
                    ssl_days_remaining: w.sslDaysRemaining,
                    ssl_expires_at: w.sslExpiresAt,
                  })),
                  response_time_trends: (
                    options?.overviewData?.responseTimeTrends ?? mockOverview.responseTimeTrends
                  ).map((t) => ({
                    hour_bucket: t.hourBucket,
                    avg_response_ms: t.avgResponseMs,
                  })),
                  self_monitoring: {
                    scheduler: {
                      healthy: (
                        options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                      ).scheduler.healthy,
                      heartbeat_age_seconds: (
                        options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                      ).scheduler.heartbeatAgeSeconds,
                      last_heartbeat_at: (
                        options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                      ).scheduler.lastHeartbeatAt,
                      last_execution_at: (
                        options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                      ).scheduler.lastExecutionAt,
                    },
                    worker: {
                      healthy: (
                        options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                      ).worker.healthy,
                      heartbeat_age_seconds: (
                        options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                      ).worker.heartbeatAgeSeconds,
                      last_heartbeat_at: (
                        options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                      ).worker.lastHeartbeatAt,
                      last_execution_at: (
                        options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                      ).worker.lastExecutionAt,
                    },
                    queue_depth: (
                      options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                    ).queueDepth,
                    max_queue_delay_seconds: (
                      options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                    ).maxQueueDelaySeconds,
                    last_execution_timestamp: (
                      options?.overviewData?.selfMonitoring ?? mockOverview.selfMonitoring
                    ).lastExecutionTimestamp,
                  },
                }),
            } as Response)
          }
        }, options?.delay ?? 0)
      })
    }
    return Promise.reject(new Error(`Unexpected fetch: ${input}`))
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

  const overviewTestRoute = createRoute({
    getParentRoute: () => uptimeRoute,
    path: '/',
    loader: uptimeOverviewRouteConfig.options.loader as never,
    component: uptimeOverviewRouteConfig.options.component as never,
    errorComponent: uptimeOverviewRouteConfig.options.errorComponent as never,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([uptimeRoute.addChildren([overviewTestRoute as never])]),
  ])

  const history = createMemoryHistory({
    initialEntries: ['/_auth/uptime'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('Uptime Overview Route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders loading skeleton while loading overview data', async () => {
    renderUptimeOverviewRoute({ delay: 500 })
    expect(await screen.findByTestId('uptime-overview-skeleton')).toBeInTheDocument()
  })

  it('renders KPI cards for total monitors, states, and uptime percentage', async () => {
    renderUptimeOverviewRoute()

    expect(await screen.findByText('16')).toBeInTheDocument() // Total monitors
    expect(screen.getByText('99.85%')).toBeInTheDocument() // Fleet uptime

    expect(screen.getByText('10')).toBeInTheDocument() // UP
    expect(screen.getByText('2')).toBeInTheDocument() // DEGRADED
    expect(screen.getByText('1')).toBeInTheDocument() // DOWN
    expect(screen.getByText('3')).toBeInTheDocument() // PAUSED
  })

  it('renders Self-Monitoring status strip with scheduler, worker, queue depth, queue delay, and execution age', async () => {
    const thirtySecsAgo = new Date(Date.now() - 30_000).toISOString()
    renderUptimeOverviewRoute({
      overviewData: {
        ...mockOverview,
        selfMonitoring: {
          ...mockOverview.selfMonitoring,
          lastExecutionTimestamp: thirtySecsAgo,
        },
      },
    })

    expect(await screen.findByTestId('self-monitoring-strip')).toBeInTheDocument()
    expect(screen.getByText(/Scheduler:/)).toBeInTheDocument()
    expect(screen.getByText(/Worker:/)).toBeInTheDocument()
    expect(screen.getByText(/Queue Depth: 0/)).toBeInTheDocument()
    expect(screen.getByText(/Queue Delay: 0s/)).toBeInTheDocument()
    expect(screen.getByText(/Last Execution: 30s ago/)).toBeInTheDocument()
  })

  it('renders project health summary cards', async () => {
    renderUptimeOverviewRoute()

    expect(await screen.findByText('Core API')).toBeInTheDocument()
    expect(screen.getByText('Frontend Web')).toBeInTheDocument()
    expect(screen.getByText('5 monitors')).toBeInTheDocument()
    expect(screen.getByText('3 monitors')).toBeInTheDocument()
    const viewLinks = screen.getAllByRole('link', { name: 'View' })
    expect(viewLinks[0]).toHaveAttribute('href', '/projects/1?tab=uptime')
  })

  it('renders active incidents and recent recoveries', async () => {
    renderUptimeOverviewRoute()

    expect(await screen.findByText('Auth Health')).toBeInTheDocument()
    expect(screen.getByText('Timeout 5000ms')).toBeInTheDocument()
    expect(screen.getByText('investigating')).toBeInTheDocument()

    expect(screen.getByText('Billing DB')).toBeInTheDocument()
    expect(screen.getByText('Connection refused')).toBeInTheDocument()
    expect(screen.getByText('resolved')).toBeInTheDocument()
  })

  it('renders SSL certificate expiration warnings', async () => {
    renderUptimeOverviewRoute()

    expect(await screen.findByText('Main Portal')).toBeInTheDocument()
    expect(screen.getByText('example.com:443')).toBeInTheDocument()
    expect(screen.getByText('5d remaining')).toBeInTheDocument()
  })

  it('renders response-time trend visuals', async () => {
    renderUptimeOverviewRoute()

    expect(await screen.findByTestId('response-time-trends')).toBeInTheDocument()
    expect(screen.getByText('143ms')).toBeInTheDocument()
    expect(screen.getByText('156ms')).toBeInTheDocument()
  })

  it('renders error component on fetch failure', async () => {
    renderUptimeOverviewRoute({ shouldFail: true })

    expect(await screen.findByText(/Failed to load uptime overview/i)).toBeInTheDocument()
  })

  it('renders empty states when collections are empty', async () => {
    const emptyOverview: UptimeOverview = {
      fleetCounts: { up: 0, degraded: 0, down: 0, unknown: 0, paused: 0, total: 0 },
      fleetUptimePct: null,
      projectSummaries: [],
      activeIncidents: [],
      recentRecoveries: [],
      sslWarnings: [],
      responseTimeTrends: [],
      selfMonitoring: {
        scheduler: {
          healthy: true,
          heartbeatAgeSeconds: 1,
          lastHeartbeatAt: 'now',
          lastExecutionAt: 'now',
        },
        worker: {
          healthy: true,
          heartbeatAgeSeconds: 1,
          lastHeartbeatAt: 'now',
          lastExecutionAt: 'now',
        },
        queueDepth: 0,
        maxQueueDelaySeconds: 0,
        lastExecutionTimestamp: 'now',
      },
    }

    renderUptimeOverviewRoute({ overviewData: emptyOverview })

    expect(await screen.findByText('No active incidents')).toBeInTheDocument()
    expect(screen.getByText('No SSL certificates expiring soon')).toBeInTheDocument()
    expect(screen.getByText('No projects found')).toBeInTheDocument()
  })
})
