import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import type { FleetStateCounts, SelfMonitoringDiagnostics } from '../../types/index.js'
import { formatRelativeTime } from '@/lib/date'
import { RiCheckboxCircleLine, RiCloseCircleLine } from '@remixicon/react'

interface FleetSummaryCardsProps {
  fleetCounts: FleetStateCounts
  fleetUptimePct: number | null
  selfMonitoring: SelfMonitoringDiagnostics
}

export function FleetSummaryCards({
  fleetCounts,
  fleetUptimePct,
  selfMonitoring,
}: FleetSummaryCardsProps) {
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
    </div>
  )
}
