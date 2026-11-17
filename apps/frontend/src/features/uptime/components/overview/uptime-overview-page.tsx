import { Await, Link } from '@tanstack/react-router'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ProjectAvatar } from '@/features/projects'
import { Skeleton } from '@/components/ui/skeleton'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { HealthBadge } from '../shared/health-badge.js'
import { usePageHeader } from '@/hooks/use-page-header'
import type { UptimeOverview } from '../../types/index.js'
import { FleetSummaryCards } from './fleet-summary-cards.js'
import { ActiveIncidentsCard } from './active-incidents-card.js'
import { ResponseTrendChart } from './response-trend-chart.js'

export function UptimeOverviewSkeleton() {
  return (
    <PageWrapper data-testid="uptime-overview-skeleton">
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
    </PageWrapper>
  )
}

export interface UptimeOverviewPageProps {
  overviewPromise: Promise<UptimeOverview>
}

export function UptimeOverviewPage({ overviewPromise }: UptimeOverviewPageProps) {
  usePageHeader({
    title: 'Uptime Overview',
    description: 'Fleet status, active incidents, and system diagnostics',
  })

  return (
    <PageWrapper>
      <Await promise={overviewPromise} fallback={<UptimeOverviewSkeleton />}>
        {(overview) => <UptimeOverviewContent overview={overview} />}
      </Await>
    </PageWrapper>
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

  return (
    <div className="space-y-5">
      <FleetSummaryCards
        fleetCounts={fleetCounts}
        fleetUptimePct={fleetUptimePct}
        selfMonitoring={selfMonitoring}
      />

      {/* Projects Health Summary Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight">Project Health</h2>
          <Link to="/projects" className="text-xs text-primary hover:underline">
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
              <Card key={project.id} className="justify-between">
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <ProjectAvatar name={project.name} size="sm" />
                    <CardTitle className="text-sm font-medium truncate">{project.name}</CardTitle>
                  </div>
                  <HealthBadge state={project.healthState} />
                </CardHeader>
                <CardContent className="flex items-center justify-between pt-2">
                  <span className="text-sm text-muted-foreground">
                    {project.totalMonitors} {project.totalMonitors === 1 ? 'monitor' : 'monitors'}
                  </span>
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: String(project.id) }}
                    search={{ tab: 'uptime' }}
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

      <ActiveIncidentsCard activeIncidents={activeIncidents} recentRecoveries={recentRecoveries} />

      <ResponseTrendChart sslWarnings={sslWarnings} responseTimeTrends={responseTimeTrends} />
    </div>
  )
}
