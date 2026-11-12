import { Await, createFileRoute, Link } from '@tanstack/react-router'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/shared/placeholder-states'
import { fetchUptimeOverview } from '@/services/fetch-uptime-overview'
import type { UptimeOverview, MonitorState, IncidentStatus } from '@/types/uptime'
import { formatRelativeTime } from '@/lib/date'
import {
  RiCheckLine,
  RiShieldCheckLine,
  RiTimeLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
} from '@remixicon/react'

export const Route = createFileRoute('/_auth/uptime/')({
  staticData: {
    breadcrumb: 'Overview',
  },
  loader: async () => {
    const overviewPromise = fetchUptimeOverview()
    return { overviewPromise }
  },
  component: UptimeOverviewPage,
  errorComponent: () => <ErrorState message="Failed to load uptime overview. Please try again." />,
})

function getStateBadgeVariant(state: MonitorState) {
  switch (state) {
    case 'UP':
      return 'success' as const
    case 'DEGRADED':
      return 'warning' as const
    case 'DOWN':
      return 'destructive' as const
    case 'UNKNOWN':
      return 'secondary' as const
    case 'PAUSED':
      return 'outline' as const
  }
}

function getIncidentBadgeVariant(status: IncidentStatus) {
  switch (status) {
    case 'resolved':
      return 'success' as const
    case 'investigating':
      return 'destructive' as const
    case 'identified':
    case 'monitoring':
      return 'warning' as const
  }
}

function UptimeOverviewSkeleton() {
  return (
    <div data-testid="uptime-overview-skeleton" className="space-y-6 pt-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-12 w-full" />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  )
}

export function UptimeOverviewPage() {
  const { overviewPromise } = Route.useLoaderData() as { overviewPromise: Promise<UptimeOverview> }

  return (
    <div className="space-y-6 pt-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Uptime Overview</h1>
          <p className="text-xs text-muted-foreground">
            Fleet status, active incidents, and system diagnostics
          </p>
        </div>
      </div>

      <Await promise={overviewPromise} fallback={<UptimeOverviewSkeleton />}>
        {(overview) => <UptimeOverviewContent overview={overview} />}
      </Await>
    </div>
  )
}

function UptimeOverviewContent({ overview }: { overview: UptimeOverview }) {
  const {
    fleetCounts,
    fleetUptimePct,
    selfMonitoring,
    projectSummaries,
    activeIncidents,
    recentRecoveries,
    sslWarnings,
    responseTimeTrends,
  } = overview

  const schedulerHeartbeat =
    selfMonitoring.scheduler.heartbeatAgeSeconds != null
      ? `${selfMonitoring.scheduler.heartbeatAgeSeconds}s ago`
      : 'never'
  const workerHeartbeat =
    selfMonitoring.worker.heartbeatAgeSeconds != null
      ? `${selfMonitoring.worker.heartbeatAgeSeconds}s ago`
      : 'never'
  const maxDelay =
    selfMonitoring.maxQueueDelaySeconds != null ? `${selfMonitoring.maxQueueDelaySeconds}s` : '0s'

  return (
    <div className="space-y-6">
      {/* 1. Self-Monitoring Status Strip */}
      <div
        data-testid="self-monitoring-strip"
        className="flex flex-wrap items-center justify-between gap-4 border bg-muted/40 px-4 py-2 text-xs"
      >
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-muted-foreground">Scheduler:</span>
            {selfMonitoring.scheduler.healthy ? (
              <span className="flex items-center gap-1 text-emerald-600 font-medium">
                <RiCheckboxCircleLine className="size-3.5" /> Healthy ({schedulerHeartbeat})
              </span>
            ) : (
              <span className="flex items-center gap-1 text-destructive font-medium">
                <RiCloseCircleLine className="size-3.5" /> Unhealthy ({schedulerHeartbeat})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-muted-foreground">Worker:</span>
            {selfMonitoring.worker.healthy ? (
              <span className="flex items-center gap-1 text-emerald-600 font-medium">
                <RiCheckboxCircleLine className="size-3.5" /> Healthy ({workerHeartbeat})
              </span>
            ) : (
              <span className="flex items-center gap-1 text-destructive font-medium">
                <RiCloseCircleLine className="size-3.5" /> Unhealthy ({workerHeartbeat})
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-muted-foreground">
          <span>Queue Depth: {selfMonitoring.queueDepth}</span>
          <span>Queue Delay: {maxDelay}</span>
          <span>
            Last Execution:{' '}
            {selfMonitoring.lastExecutionTimestamp
              ? formatRelativeTime(selfMonitoring.lastExecutionTimestamp) || 'just now'
              : 'N/A'}
          </span>
        </div>
      </div>

      {/* 2. KPI Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-7">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Total Monitors</CardDescription>
            <CardTitle className="text-2xl font-bold">{fleetCounts.total}</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[10px] text-muted-foreground">Monitored targets</span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Fleet Uptime</CardDescription>
            <CardTitle className="text-2xl font-bold">
              {fleetUptimePct != null ? `${fleetUptimePct.toFixed(2)}%` : 'N/A'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[10px] text-muted-foreground">24-hour fleet availability</span>
          </CardContent>
        </Card>

        <Card className="border-emerald-500/30">
          <CardHeader className="pb-1">
            <CardDescription className="text-emerald-600 dark:text-emerald-400">UP</CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {fleetCounts.up}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[10px] text-muted-foreground">Fully operational</span>
          </CardContent>
        </Card>

        <Card className="border-amber-500/30">
          <CardHeader className="pb-1">
            <CardDescription className="text-amber-600 dark:text-amber-400">
              DEGRADED
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {fleetCounts.degraded}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[10px] text-muted-foreground">Degraded performance</span>
          </CardContent>
        </Card>

        <Card className="border-destructive/30">
          <CardHeader className="pb-1">
            <CardDescription className="text-destructive">DOWN</CardDescription>
            <CardTitle className="text-2xl font-bold text-destructive">
              {fleetCounts.down}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[10px] text-muted-foreground">Unreachable / failing</span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>UNKNOWN</CardDescription>
            <CardTitle className="text-2xl font-bold text-muted-foreground">
              {fleetCounts.unknown}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[10px] text-muted-foreground">Awaiting check</span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>PAUSED</CardDescription>
            <CardTitle className="text-2xl font-bold text-muted-foreground">
              {fleetCounts.paused}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[10px] text-muted-foreground">Temporarily suspended</span>
          </CardContent>
        </Card>
      </div>

      {/* 3. Projects Health Summary Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight">Project Health</h2>
          <Link to={'/uptime/projects' as never} className="text-xs text-primary hover:underline">
            View all projects &rarr;
          </Link>
        </div>

        {projectSummaries.length === 0 ? (
          <div className="border border-dashed p-6 text-center text-xs text-muted-foreground">
            No projects found
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {projectSummaries.map((project) => (
              <Card key={project.id}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{project.name}</CardTitle>
                  <Badge variant={getStateBadgeVariant(project.healthState)}>
                    {project.healthState}
                  </Badge>
                </CardHeader>
                <CardContent className="flex items-center justify-between pt-2">
                  <span className="text-xs text-muted-foreground">
                    {project.totalMonitors} {project.totalMonitors === 1 ? 'monitor' : 'monitors'}
                  </span>
                  <Link
                    to={'/uptime/projects' as never}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    View
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* 4. Active Incidents & Recent Recoveries */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-semibold">Active Incidents</CardTitle>
              <CardDescription>Ongoing outages and disruptions</CardDescription>
            </div>
            <Link
              to={'/uptime/incidents' as never}
              className="text-xs text-primary hover:underline"
            >
              Incidents &rarr;
            </Link>
          </CardHeader>
          <CardContent>
            {activeIncidents.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-6 text-center">
                <RiCheckLine className="size-8 text-emerald-500 mb-1" />
                <p className="text-xs font-medium">No active incidents</p>
                <p className="text-[11px] text-muted-foreground">All monitored services healthy</p>
              </div>
            ) : (
              <div className="divide-y text-xs">
                {activeIncidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">
                          {inc.monitorName || `Monitor #${inc.monitorId}`}
                        </span>
                        <Badge variant={getIncidentBadgeVariant(inc.status)} size="sm">
                          {inc.status}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground mt-0.5">{inc.cause}</p>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {new Date(inc.startedAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-semibold">Recent Recoveries</CardTitle>
              <CardDescription>Resolved incidents in the last 24h</CardDescription>
            </div>
            <Link
              to={'/uptime/incidents' as never}
              className="text-xs text-primary hover:underline"
            >
              History &rarr;
            </Link>
          </CardHeader>
          <CardContent>
            {recentRecoveries.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground">
                <p className="text-xs">No recent recoveries</p>
              </div>
            ) : (
              <div className="divide-y text-xs">
                {recentRecoveries.map((inc) => (
                  <div
                    key={inc.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">
                          {inc.monitorName || `Monitor #${inc.monitorId}`}
                        </span>
                        <Badge variant="success" size="sm">
                          {inc.status}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground mt-0.5">{inc.cause}</p>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {inc.durationSeconds
                        ? `${Math.round(inc.durationSeconds / 60)}m duration`
                        : 'resolved'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 5. SSL Warnings & Response Time Trends */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">SSL Certificate Expiration</CardTitle>
            <CardDescription>Certificates expiring within 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            {sslWarnings.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground">
                <RiShieldCheckLine className="size-8 text-emerald-500 mb-1" />
                <p className="text-xs">No SSL certificates expiring soon</p>
              </div>
            ) : (
              <div className="divide-y text-xs">
                {sslWarnings.map((warning) => (
                  <div
                    key={warning.monitorId}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold">{warning.monitorName}</span>
                      <p className="text-muted-foreground">
                        {warning.targetHost}
                        {warning.targetPort ? `:${warning.targetPort}` : ''}
                      </p>
                    </div>
                    <Badge variant={warning.sslDaysRemaining <= 7 ? 'destructive' : 'warning'}>
                      {warning.sslDaysRemaining}d remaining
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card data-testid="response-time-trends">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Response Time Trends</CardTitle>
            <CardDescription>Fleet hourly average response time (ms)</CardDescription>
          </CardHeader>
          <CardContent>
            {responseTimeTrends.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground">
                <RiTimeLine className="size-8 mb-1" />
                <p className="text-xs">No trend data available yet</p>
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {responseTimeTrends.slice(-8).map((point, idx) => (
                    <div key={idx} className="border p-2 text-center rounded-none bg-muted/20">
                      <div className="text-[10px] text-muted-foreground truncate">
                        {new Date(point.hourBucket).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                      <div className="text-sm font-semibold mt-0.5">
                        {Math.round(point.avgResponseMs)}ms
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
