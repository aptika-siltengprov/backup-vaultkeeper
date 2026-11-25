import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { RiInbox2Line } from '@remixicon/react'
import { Await, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import type { App, DashboardStats, StorageTarget } from '../../types'
import { TriggerBackupDialog } from '../apps/trigger-backup-dialog'
import { DashboardSummaryCards } from './dashboard-summary-cards'
import { QuickTriggerSection } from './quick-trigger-section'
import { RecentJobsTable } from './recent-jobs-table'

export interface BackupDashboardPageProps {
  statsPromise: Promise<DashboardStats>
  appsPromise: Promise<App[]>
  storageTargetsPromise: Promise<StorageTarget[]>
}

export function DashboardLoadingSkeleton() {
  return (
    <PageWrapper>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="h-12 pb-2" />
            <CardContent className="h-16" />
          </Card>
        ))}
      </div>
      <TableSkeleton columnWidths={['w-24', 'w-32', 'w-24', 'w-32']} />
    </PageWrapper>
  )
}

export function BackupDashboardPage({
  statsPromise,
  appsPromise,
  storageTargetsPromise,
}: BackupDashboardPageProps) {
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
    <PageWrapper>
      <Await promise={combinedPromise} fallback={<DashboardLoadingSkeleton />}>
        {([stats, apps, storageTargets]) => {
          if (stats.appsCount === 0) {
            return (
              <Empty className="py-12 border border-dashed rounded-xl bg-card">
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
                    <Link to="/projects">Create Project</Link>
                  </Button>
                </EmptyContent>
              </Empty>
            )
          }

          return (
            <>
              <DashboardSummaryCards stats={stats} />

              {stats.overdueProjects && stats.overdueProjects.length > 0 && (
                <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-destructive">Overdue Backup:</span>
                  {stats.overdueProjects.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center rounded-md bg-destructive px-2 py-0.5 text-xs font-medium text-destructive-foreground"
                    >
                      {p.name} ({p.key})
                    </span>
                  ))}
                </div>
              )}

              {stats.verificationFailedProjects && stats.verificationFailedProjects.length > 0 && (
                <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-destructive">Verification Failed:</span>
                  {stats.verificationFailedProjects.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center rounded-md bg-destructive px-2 py-0.5 text-xs font-medium text-destructive-foreground"
                      title={p.errorMessage ?? undefined}
                    >
                      {p.name} ({p.key})
                    </span>
                  ))}
                </div>
              )}

              <div className="grid gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2 space-y-4">
                  <RecentJobsTable jobs={stats.recentJobs} />
                </div>
                <QuickTriggerSection
                  apps={apps}
                  storageTargets={storageTargets}
                  onTrigger={(app) => {
                    setTriggerApp(app)
                    setTriggerOpen(true)
                  }}
                />
              </div>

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
    </PageWrapper>
  )
}
