import { Await, createFileRoute, Link, useNavigate, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { TriggerBadge } from '@/components/shared/trigger-badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  EmptyContent,
} from '@/components/ui/empty'
import { TriggerBackupDialog } from '@/routes/_auth/apps/-components/trigger-backup-dialog'
import { usePageHeader } from '@/hooks/use-page-header'
import { fetchDashboardStats } from '@/services/fetch-dashboard-stats'
import { fetchApps } from '@/services/fetch-apps'
import { list as listStorageTargets } from '@/services/storage-targets-api'
import { formatDuration } from '@/lib/formatters'
import { formatRelativeTime } from '@/lib/date'
import type { App, StorageTarget, DashboardStats } from '@/types'
import {
  RiApps2AddLine,
  RiServerLine,
  RiHistoryLine,
  RiLoaderLine,
  RiPlayLine,
  RiInbox2Line,
} from '@remixicon/react'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_auth/')({
  staticData: {
    breadcrumb: 'Dashboard',
    title: 'Dashboard',
    description: 'Overview of your apps, storage targets, and recent backup jobs',
  },
  loader: async () => {
    const statsPromise = fetchDashboardStats()
    const appsPromise = fetchApps()
    const storageTargetsPromise = listStorageTargets()
    return { statsPromise, appsPromise, storageTargetsPromise }
  },
  component: DashboardPage,
  errorComponent: () => (
    <ErrorState message="Failed to load dashboard. Please try again." className="rounded-md pt-4" />
  ),
})

function renderStatusBadge(status: string) {
  switch (status) {
    case 'triggered':
      return <Badge variant="info">Triggered</Badge>
    case 'in_progress':
      return (
        <Badge variant="info">
          <RiLoaderLine className="h-3 w-3 animate-spin mr-1 inline" />
          In Progress
        </Badge>
      )
    case 'success':
      return <Badge variant="success">Success</Badge>
    case 'failed':
      return <Badge variant="destructive">Failed</Badge>
    case 'rejected':
      return <Badge variant="warning">Rejected</Badge>
    default:
      return <Badge variant="muted">{status}</Badge>
  }
}

export function DashboardPage() {
  const { statsPromise, appsPromise, storageTargetsPromise } = Route.useLoaderData() as {
    statsPromise: Promise<DashboardStats>
    appsPromise: Promise<App[]>
    storageTargetsPromise: Promise<StorageTarget[]>
  }

  const navigate = useNavigate()
  const router = useRouter()

  const [triggerApp, setTriggerApp] = React.useState<App | null>(null)
  const [triggerOpen, setTriggerOpen] = React.useState(false)

  const combinedPromise = React.useMemo(() => {
    return Promise.all([statsPromise, appsPromise, storageTargetsPromise])
  }, [statsPromise, appsPromise, storageTargetsPromise])

  usePageHeader({
    title: 'Dashboard',
    description: 'Overview of your apps, storage targets, and recent backup jobs',
  })

  return (
    <div className="space-y-6 pt-4">
      <Await
        promise={combinedPromise}
        fallback={
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}>
                  <CardHeader className="h-12 pb-2" />
                  <CardContent className="h-16" />
                </Card>
              ))}
            </div>
            <TableSkeleton columnWidths={['w-24', 'w-32', 'w-24', 'w-32']} />
          </div>
        }
      >
        {([stats, apps, storageTargets]) => {
          if (stats.appsCount === 0) {
            return (
              <Empty className="py-12 border border-dashed rounded-none bg-card">
                <EmptyHeader>
                  <div className="flex justify-center text-muted-foreground mb-1">
                    <RiInbox2Line className="size-12 stroke-[1.5]" />
                  </div>
                  <EmptyTitle>No Apps Configured</EmptyTitle>
                  <EmptyDescription>
                    Get started by creating your first App to monitor and trigger backups.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button asChild>
                    <Link to="/apps">Create App</Link>
                  </Button>
                </EmptyContent>
              </Empty>
            )
          }

          const appsWithDefault = apps.filter((app) => app.defaultStorageTargetId !== null)

          return (
            <>
              {/* Summary Cards Grid */}
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {/* Apps Card */}
                <Link to="/apps" className="block transition-transform hover:scale-[1.01]">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        Apps
                      </CardTitle>
                      <RiApps2AddLine className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{stats.appsCount}</div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Active configured applications
                      </p>
                    </CardContent>
                  </Card>
                </Link>

                {/* Storage Targets Card */}
                <Link
                  to="/storage-targets"
                  className="block transition-transform hover:scale-[1.01]"
                >
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        Storage Targets
                      </CardTitle>
                      <RiServerLine className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{stats.storageTargetsCount}</div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Active destination targets
                      </p>
                    </CardContent>
                  </Card>
                </Link>

                {/* Backup Jobs (7d) Card */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Backup Jobs (7d)
                    </CardTitle>
                    <RiHistoryLine className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent className="pt-1">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        <span className="text-muted-foreground">Success:</span>
                        <span className="font-semibold">{stats.jobsByStatus.success}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-red-500" />
                        <span className="text-muted-foreground">Failed:</span>
                        <span className="font-semibold">{stats.jobsByStatus.failed}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-amber-500" />
                        <span className="text-muted-foreground">Rejected:</span>
                        <span className="font-semibold">{stats.jobsByStatus.rejected}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-blue-500" />
                        <span className="text-muted-foreground">In Progress:</span>
                        <span className="font-semibold">{stats.jobsByStatus.in_progress}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Active Jobs Card */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Active Jobs
                    </CardTitle>
                    <RiLoaderLine
                      className={cn(
                        'h-4 w-4 text-muted-foreground',
                        stats.activeJobsCount > 0 && 'animate-spin text-blue-500',
                      )}
                    />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold flex items-center gap-2">
                      {stats.activeJobsCount}
                      {stats.activeJobsCount > 0 && (
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">Currently running backups</p>
                  </CardContent>
                </Card>
              </div>

              {/* Main Content Grid: Table + Quick Trigger */}
              <div className="grid gap-6 lg:grid-cols-3">
                {/* Recent Backup Jobs Table */}
                <div className="lg:col-span-2 space-y-4">
                  <h2 className="text-lg font-semibold tracking-tight">Recent Backup Jobs</h2>
                  <div className="rounded-none border bg-card overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Job ID</TableHead>
                          <TableHead>App</TableHead>
                          <TableHead>Storage Target</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Trigger</TableHead>
                          <TableHead>Triggered At</TableHead>
                          <TableHead>Duration</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {stats.recentJobs.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={7} className="h-24 text-center">
                              <span className="text-muted-foreground text-sm">
                                No backup jobs found.
                              </span>
                            </TableCell>
                          </TableRow>
                        ) : (
                          stats.recentJobs.map((job) => (
                            <TableRow
                              key={job.id}
                              className="cursor-pointer hover:bg-muted/50 transition-colors"
                              onClick={() =>
                                navigate({
                                  to: '/apps/$appId',
                                  params: { appId: String(job.appId) },
                                })
                              }
                            >
                              <TableCell className="font-mono text-xs font-semibold">
                                {job.id.substring(0, 10)}...
                              </TableCell>
                              <TableCell className="font-medium">
                                {job.appName || `App #${job.appId}`}
                              </TableCell>
                              <TableCell>{job.storageTargetName}</TableCell>
                              <TableCell>{renderStatusBadge(job.status)}</TableCell>
                              <TableCell>
                                {<TriggerBadge triggeredBy={job.triggeredBy} />}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {formatRelativeTime(job.triggeredAt)}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {formatDuration(job.durationSeconds)}
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Quick Trigger Section */}
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold tracking-tight">Quick Trigger</h2>
                  <Card className="rounded-none bg-card">
                    <CardContent className="p-0">
                      {appsWithDefault.length === 0 ? (
                        <div className="p-6 text-center text-sm text-muted-foreground">
                          No apps have a default Storage Target configured. Configure one on the App
                          details page.
                        </div>
                      ) : (
                        <div className="divide-y">
                          {appsWithDefault.map((app) => {
                            const logoUrl = app.logoPath
                              ? app.logoPath.startsWith('http')
                                ? app.logoPath
                                : `/${app.logoPath}`
                              : `https://api.dicebear.com/10.x/identicon/svg?backgroundColor=ffffff&seed=${encodeURIComponent(app.name)}`
                            return (
                              <div
                                key={app.id}
                                className="flex items-center justify-between p-4 hover:bg-muted/5 transition-colors"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center border bg-card overflow-hidden">
                                    <img
                                      src={logoUrl}
                                      alt={app.name}
                                      className="h-full w-full object-cover"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <Link
                                      to="/apps/$appId"
                                      params={{ appId: String(app.id) }}
                                      className="font-semibold text-sm hover:underline block truncate"
                                    >
                                      {app.name}
                                    </Link>
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5 min-w-0">
                                      <span className="truncate">
                                        Default: {app.defaultStorageTarget?.name}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setTriggerApp(app)
                                    setTriggerOpen(true)
                                  }}
                                  disabled={app.defaultStorageTarget?.status !== 'active'}
                                  className="ml-2"
                                >
                                  <RiPlayLine className="h-4 w-4" />
                                  Trigger
                                </Button>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>

              {/* Shared Trigger Backup Dialog */}
              {triggerApp && (
                <TriggerBackupDialog
                  app={triggerApp}
                  activeTargets={storageTargets.filter((t) => t.status === 'active')}
                  open={triggerOpen}
                  onOpenChange={setTriggerOpen}
                  onSuccess={async () => {
                    setTriggerOpen(false)
                    await router.invalidate()
                  }}
                />
              )}
            </>
          )
        }}
      </Await>
    </div>
  )
}
