import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { HealthBadge } from '@/components/shared/health-badge'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate } from '@/lib/date'
import {
  deleteUptimeMonitor,
  pauseUptimeMonitor,
  resumeUptimeMonitor,
} from '../../api/uptime-monitors-api.js'
import type { Incident, MonitorMetrics, UptimeMonitor, UptimeProject } from '../../types/index.js'
import {
  RiDeleteBinLine,
  RiEditLine,
  RiPauseCircleLine,
  RiPlayCircleLine,
  RiShieldCheckLine,
  RiShieldLine,
} from '@remixicon/react'
import { Await, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { MonitorModal } from './monitor-modal.js'
import { MonitorMetricsRollup } from './monitor-metrics-rollup.js'
import { MonitorChecksTable } from './monitor-checks-table.js'
import { MonitorIncidentsTable } from './monitor-incidents-table.js'

export interface UptimeMonitorDetailPageProps {
  monitorPromise: Promise<UptimeMonitor>
  metricsPromise: Promise<MonitorMetrics>
  incidentsPromise: Promise<Incident[]>
  projectsPromise: Promise<UptimeProject[]>
}

export function UptimeMonitorDetailPage({
  monitorPromise,
  metricsPromise,
  incidentsPromise,
  projectsPromise,
}: UptimeMonitorDetailPageProps) {
  return (
    <PageWrapper>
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
    </PageWrapper>
  )
}

function MonitorDetailContent({
  initialMonitor,
  metrics,
  incidents,
  projects,
}: {
  initialMonitor: UptimeMonitor
  metrics: MonitorMetrics
  incidents: Incident[]
  projects: UptimeProject[]
}) {
  const router = useRouter()
  const [monitor, setMonitor] = React.useState<UptimeMonitor>(initialMonitor)
  const [isEditOpen, setIsEditOpen] = React.useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false)
  const [isTogglingPause, setIsTogglingPause] = React.useState(false)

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

  usePageHeader({
    title: monitor.name,
    description:
      monitor.targetUrl ||
      (monitor.targetHost
        ? `${monitor.targetHost}${monitor.targetPort ? `:${monitor.targetPort}` : ''}`
        : undefined) ||
      `${monitor.type.toUpperCase()} monitor`,
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <HealthBadge state={monitor.state} />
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
              <StatusBadge
                status={
                  monitor.sslDaysRemaining <= (monitor.sslWarnDays ?? 14) ? 'warning' : 'muted'
                }
                className="text-xs"
              >
                {monitor.sslDaysRemaining} days remaining
              </StatusBadge>
            )}
          </CardHeader>
        </Card>
      )}

      <MonitorMetricsRollup metrics={metrics} />

      <MonitorChecksTable rawChecks={metrics.rawChecks} />

      <MonitorIncidentsTable incidents={incidents} />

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
