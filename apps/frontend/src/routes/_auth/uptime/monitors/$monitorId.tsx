import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDate, formatRelativeTime } from '@/lib/date'
import { deleteUptimeMonitor } from '@/services/delete-uptime-monitor'
import { fetchUptimeIncidents } from '@/services/fetch-uptime-incidents'
import { fetchUptimeMonitor } from '@/services/fetch-uptime-monitor'
import { fetchUptimeMonitorMetrics } from '@/services/fetch-uptime-monitor-metrics'
import { fetchUptimeProjects } from '@/services/fetch-uptime-projects'
import { pauseUptimeMonitor } from '@/services/pause-uptime-monitor'
import { resumeUptimeMonitor } from '@/services/resume-uptime-monitor'
import type {
  Incident,
  MonitorMetrics,
  MonitorState,
  UptimeMonitor,
  UptimeProject,
} from '@/types/uptime'
import {
  RiArrowDownSLine,
  RiArrowLeftLine,
  RiArrowRightSLine,
  RiCheckLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiEditLine,
  RiPauseCircleLine,
  RiPlayCircleLine,
  RiShieldCheckLine,
  RiShieldLine,
} from '@remixicon/react'
import { Await, createFileRoute, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { MonitorModal } from './-components/monitor-modal'

export const Route = createFileRoute('/_auth/uptime/monitors/$monitorId')({
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as { monitorPromise?: Promise<{ name: string }> } | undefined
      if (loaderData?.monitorPromise) {
        return loaderData.monitorPromise.then((m) => m.name ?? 'Monitor Detail')
      }
      return 'Monitor Detail'
    },
  },
  loader: ({ params: { monitorId } }) => {
    const id = Number(monitorId)
    const monitorPromise = fetchUptimeMonitor(id)
    const metricsPromise = fetchUptimeMonitorMetrics(id)
    const incidentsPromise = fetchUptimeIncidents({ monitorId: id })
    const projectsPromise = fetchUptimeProjects()
    return { monitorPromise, metricsPromise, incidentsPromise, projectsPromise }
  },
  component: MonitorDetailPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load monitor details. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function MonitorDetailPage() {
  const { monitorPromise, metricsPromise, incidentsPromise, projectsPromise } =
    Route.useLoaderData() as {
      monitorPromise: Promise<UptimeMonitor>
      metricsPromise: Promise<MonitorMetrics>
      incidentsPromise: Promise<Incident[]>
      projectsPromise: Promise<UptimeProject[]>
    }

  return (
    <div className="space-y-6 pt-4">
      <Await
        promise={Promise.all([monitorPromise, metricsPromise, incidentsPromise, projectsPromise])}
        fallback={<TableSkeleton rowCount={6} columnWidths={['w-48', 'w-32', 'w-24', 'w-24']} />}
      >
        {([monitor, metrics, incidents, projects]) => (
          <MonitorDetailContent
            initialMonitor={monitor}
            metrics={metrics}
            incidents={incidents}
            projects={projects}
          />
        )}
      </Await>
    </div>
  )
}

function getStateBadgeVariant(state: MonitorState) {
  switch (state) {
    case 'UP':
      return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
    case 'DEGRADED':
      return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
    case 'DOWN':
      return 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
    case 'PAUSED':
      return 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20'
    default:
      return 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20'
  }
}

function formatLatency(ms: number | null): string {
  if (ms === null || ms === undefined) return '—'
  return `${Number(ms.toFixed(1))} ms`
}

function formatPercentage(pct: number | null): string {
  if (pct === null || pct === undefined) return '—'
  return `${Number(pct.toFixed(1))}%`
}

function formatDurationSeconds(seconds: number | null): string {
  if (seconds === null || seconds === undefined) return '—'
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`
}

interface DetailContentProps {
  initialMonitor: UptimeMonitor
  metrics: MonitorMetrics
  incidents: Incident[]
  projects: UptimeProject[]
}

function MonitorDetailContent({
  initialMonitor,
  metrics,
  incidents,
  projects,
}: DetailContentProps) {
  const router = useRouter()
  const [monitor, setMonitor] = React.useState<UptimeMonitor>(initialMonitor)
  const [isEditOpen, setIsEditOpen] = React.useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false)
  const [isTogglingPause, setIsTogglingPause] = React.useState(false)
  const [expandedCheckId, setExpandedCheckId] = React.useState<number | null>(null)

  const isPaused = monitor.isPaused || monitor.state === 'PAUSED'

  const handleTogglePause = async () => {
    setIsTogglingPause(true)
    try {
      const res = isPaused
        ? await resumeUptimeMonitor(monitor.id)
        : await pauseUptimeMonitor(monitor.id)

      if (!res.success) {
        toast.error(res.error || 'Failed to update monitor state')
        return
      }

      toast.success(isPaused ? 'Monitor resumed' : 'Monitor paused')
      if (res.data) {
        setMonitor(res.data)
      }
      await router.invalidate()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setIsTogglingPause(false)
    }
  }

  const handleDelete = async () => {
    try {
      const res = await deleteUptimeMonitor(monitor.id)
      if (!res.success) {
        toast.error(res.error || 'Failed to delete monitor')
        return
      }
      toast.success('Monitor deleted')
      await router.navigate({ to: '/uptime/monitors' })
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            to="/uptime/monitors"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <RiArrowLeftLine className="size-3.5" />
            Back to Monitors
          </Link>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <h1 className="text-xl font-bold tracking-tight">{monitor.name}</h1>
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${getStateBadgeVariant(
                monitor.state,
              )}`}
            >
              {monitor.state}
            </span>
            <Badge variant="outline" className="text-xs uppercase font-mono">
              {monitor.type}
            </Badge>
            {monitor.isCritical && (
              <Badge variant="destructive" className="text-xs">
                Critical
              </Badge>
            )}
            {monitor.environment && (
              <Badge variant="secondary" className="text-xs">
                {monitor.environment}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {monitor.targetUrl && (
              <span className="font-mono truncate max-w-md">{monitor.targetUrl}</span>
            )}
            {!monitor.targetUrl && monitor.targetHost && (
              <span className="font-mono">
                {monitor.targetHost}
                {monitor.targetPort ? `:${monitor.targetPort}` : ''}
              </span>
            )}
            <span>• Interval: {monitor.intervalSeconds}s</span>
            <span>• Timeout: {monitor.timeoutMs}ms</span>
            <span>• Threshold: {monitor.failureThreshold} failed checks</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleTogglePause}
            disabled={isTogglingPause}
            aria-label={isPaused ? 'Resume monitor' : 'Pause monitor'}
          >
            {isPaused ? (
              <>
                <RiPlayCircleLine className="size-4 mr-1 text-emerald-500" />
                Resume
              </>
            ) : (
              <>
                <RiPauseCircleLine className="size-4 mr-1 text-amber-500" />
                Pause
              </>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsEditOpen(true)}
            aria-label="Edit monitor"
          >
            <RiEditLine className="size-4 mr-1" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsDeleteOpen(true)}
            className="text-red-500 hover:text-red-600 hover:bg-red-500/10"
            aria-label="Delete monitor"
          >
            <RiDeleteBinLine className="size-4" />
          </Button>
        </div>
      </div>

      {/* SSL Certificate Expiry Banner / Card if available */}
      {(monitor.sslDaysRemaining !== null || monitor.type === 'ssl') && (
        <Card className="border-border/60">
          <CardHeader className="py-3 px-4 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              {monitor.sslDaysRemaining !== null &&
              monitor.sslDaysRemaining <= (monitor.sslWarnDays ?? 14) ? (
                <RiShieldLine className="size-5 text-amber-500" />
              ) : (
                <RiShieldCheckLine className="size-5 text-emerald-500" />
              )}
              <div>
                <CardTitle className="text-sm font-semibold">SSL / TLS Certificate</CardTitle>
                <CardDescription className="text-xs">
                  {monitor.sslExpiresAt
                    ? `Expires on ${formatDate(monitor.sslExpiresAt)}`
                    : 'Certificate status'}
                </CardDescription>
              </div>
            </div>
            {monitor.sslDaysRemaining !== null && (
              <Badge
                variant={
                  monitor.sslDaysRemaining <= (monitor.sslWarnDays ?? 14) ? 'warning' : 'outline'
                }
                className="text-xs"
              >
                {monitor.sslDaysRemaining} days remaining
              </Badge>
            )}
          </CardHeader>
        </Card>
      )}

      {/* Availability Metrics (4 Cards) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Availability 24h</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatPercentage(metrics.availability.uptime24h)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Availability 7d</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatPercentage(metrics.availability.uptime7d)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Availability 30d</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatPercentage(metrics.availability.uptime30d)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Availability 1y</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatPercentage(metrics.availability.uptime1y)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Latency Stats Cards (5 Cards) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Current Latency</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatLatency(metrics.latency.current)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Average Latency</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatLatency(metrics.latency.avg)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Min Latency</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatLatency(metrics.latency.min)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Max Latency</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatLatency(metrics.latency.max)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">P95 Latency</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatLatency(metrics.latency.p95)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Response-Time Trend / Phase Breakdown */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">
            Response Time Trend & Phase Breakdown
          </CardTitle>
          <CardDescription className="text-xs">
            Latency breakdown (DNS, TCP, TLS, TTFB) across recent check executions
          </CardDescription>
        </CardHeader>
        <CardContent>
          {metrics.rawChecks.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No recent check telemetry recorded yet.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-blue-500" /> DNS
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-amber-500" /> TCP
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-purple-500" /> TLS
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-emerald-500" /> TTFB
                </span>
              </div>

              {/* Stacked Phase Telemetry Bars */}
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {metrics.rawChecks.slice(0, 10).map((check) => {
                  const total = Math.max(check.responseTimeMs, 1)
                  const dnsPct = ((check.dnsTimeMs ?? 0) / total) * 100
                  const tcpPct = ((check.tcpTimeMs ?? 0) / total) * 100
                  const tlsPct = ((check.tlsTimeMs ?? 0) / total) * 100
                  const ttfbPct = ((check.ttfbMs ?? 0) / total) * 100

                  return (
                    <div key={check.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-muted-foreground">
                          {formatRelativeTime(check.checkedAt)}
                        </span>
                        <span className="font-semibold">{formatLatency(check.responseTimeMs)}</span>
                      </div>
                      <div className="flex h-2.5 w-full overflow-hidden rounded bg-secondary/50">
                        {dnsPct > 0 && (
                          <div
                            style={{ width: `${dnsPct}%` }}
                            className="bg-blue-500"
                            title={`DNS: ${formatLatency(check.dnsTimeMs)}`}
                          />
                        )}
                        {tcpPct > 0 && (
                          <div
                            style={{ width: `${tcpPct}%` }}
                            className="bg-amber-500"
                            title={`TCP: ${formatLatency(check.tcpTimeMs)}`}
                          />
                        )}
                        {tlsPct > 0 && (
                          <div
                            style={{ width: `${tlsPct}%` }}
                            className="bg-purple-500"
                            title={`TLS: ${formatLatency(check.tlsTimeMs)}`}
                          />
                        )}
                        {ttfbPct > 0 && (
                          <div
                            style={{ width: `${ttfbPct}%` }}
                            className="bg-emerald-500"
                            title={`TTFB: ${formatLatency(check.ttfbMs)}`}
                          />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Check Cycles with Expandable Assertions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Recent Check Cycles</CardTitle>
          <CardDescription className="text-xs">
            Individual probe executions and assertion evaluation outcomes
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {metrics.rawChecks.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No check cycles recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="text-xs">
                    <TableHead className="w-8"></TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Status Code</TableHead>
                    <TableHead>Total Latency</TableHead>
                    <TableHead>Diagnostics / Error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {metrics.rawChecks.map((check) => {
                    const isExpanded = expandedCheckId === check.id
                    const assertions = check.assertionsResult || []

                    return (
                      <React.Fragment key={check.id}>
                        <TableRow className="text-xs hover:bg-muted/40 transition-colors">
                          <TableCell className="p-2 text-center">
                            {assertions.length > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="size-6 p-0"
                                onClick={() => setExpandedCheckId(isExpanded ? null : check.id)}
                                aria-label={
                                  isExpanded ? 'Collapse assertions' : 'Expand assertions'
                                }
                              >
                                {isExpanded ? (
                                  <RiArrowDownSLine className="size-4" />
                                ) : (
                                  <RiArrowRightSLine className="size-4" />
                                )}
                              </Button>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-muted-foreground whitespace-nowrap">
                            {formatDate(check.checkedAt)}
                          </TableCell>
                          <TableCell>
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${getStateBadgeVariant(
                                check.state,
                              )}`}
                            >
                              {check.state}
                            </span>
                          </TableCell>
                          <TableCell className="font-mono font-medium">
                            {check.statusCode ?? '—'}
                          </TableCell>
                          <TableCell className="font-mono font-medium">
                            {formatLatency(check.responseTimeMs)}
                          </TableCell>
                          <TableCell className="max-w-xs truncate text-muted-foreground">
                            {check.errorMessage ? (
                              <span className="text-red-500 font-medium">{check.errorMessage}</span>
                            ) : assertions.length > 0 ? (
                              <span className="text-xs text-muted-foreground">
                                {assertions.filter((a) => a.passed).length}/{assertions.length}{' '}
                                assertions passed
                              </span>
                            ) : (
                              'OK'
                            )}
                          </TableCell>
                        </TableRow>

                        {/* Expanded Per-Assertion Details */}
                        {isExpanded && assertions.length > 0 && (
                          <TableRow className="bg-muted/20">
                            <TableCell colSpan={6} className="py-2.5 px-6">
                              <div className="space-y-2">
                                <div className="text-xs font-semibold text-muted-foreground">
                                  Evaluated Assertions ({assertions.length}):
                                </div>
                                <div className="divide-y divide-border/40 rounded border bg-card text-xs">
                                  {assertions.map((a, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between p-2"
                                    >
                                      <div className="flex items-center gap-2">
                                        {a.passed ? (
                                          <RiCheckLine className="size-4 text-emerald-500" />
                                        ) : (
                                          <RiCloseLine className="size-4 text-red-500" />
                                        )}
                                        <Badge variant="outline" className="text-xs font-mono">
                                          {a.type}
                                        </Badge>
                                        <span className="text-xs text-foreground font-medium">
                                          {a.message ||
                                            (a.passed ? 'Assertion passed' : 'Assertion failed')}
                                        </span>
                                      </div>
                                      <Badge
                                        variant={a.passed ? 'success' : 'destructive'}
                                        size="sm"
                                      >
                                        {a.passed ? 'PASSED' : 'FAILED'}
                                      </Badge>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Monitor-Scoped Incident History */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">Incident History</CardTitle>
            <CardDescription className="text-xs">
              Past outages and degradation incidents scoped to this monitor
            </CardDescription>
          </div>
          <Link
            to="/uptime/incidents"
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            All Incidents &rarr;
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {incidents.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No incidents recorded for this monitor.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead>Status</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Title / Cause</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead className="w-16"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {incidents.map((incident) => (
                  <TableRow key={incident.id} className="text-xs">
                    <TableCell>
                      <Badge
                        variant={incident.status === 'resolved' ? 'success' : 'destructive'}
                        size="sm"
                      >
                        {incident.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={incident.severity === 'degraded' ? 'warning' : 'destructive'}
                        className="text-xs uppercase font-mono"
                      >
                        {incident.severity || 'down'}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium">
                      {incident.title || incident.cause}
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {formatDate(incident.startedAt)}
                    </TableCell>
                    <TableCell className="font-mono text-muted-foreground">
                      {formatDurationSeconds(incident.durationSeconds)}
                    </TableCell>
                    <TableCell>
                      <Link
                        to="/uptime/incidents/$incidentId"
                        params={{ incidentId: String(incident.id) }}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        View
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Edit Monitor Modal */}
      <MonitorModal
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        projects={projects}
        monitor={monitor}
        onSuccess={async () => {
          setIsEditOpen(false)
          await router.invalidate()
        }}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="Delete Monitor"
        description={`Are you sure you want to delete "${monitor.name}"? All check logs and metrics will be permanently deleted.`}
        confirmText="Delete"
        onConfirm={handleDelete}
      />
    </div>
  )
}
