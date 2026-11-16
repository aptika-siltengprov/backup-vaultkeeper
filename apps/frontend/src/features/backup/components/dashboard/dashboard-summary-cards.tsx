import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Link } from '@tanstack/react-router'
import { RiApps2AddLine, RiServerLine, RiHistoryLine, RiLoaderLine } from '@remixicon/react'
import { cn } from '@/lib/utils'
import type { DashboardStats } from '../../types'

export interface DashboardSummaryCardsProps {
  stats: DashboardStats
}

export function DashboardSummaryCards({ stats }: DashboardSummaryCardsProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {/* Apps Card */}
      <Link to="/backups/projects" className="block transition-transform hover:scale-[1.01]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">Apps</CardTitle>
            <RiApps2AddLine className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.appsCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Active configured applications</p>
          </CardContent>
        </Card>
      </Link>

      {/* Storage Targets Card */}
      <Link to="/storage-targets" className="block transition-transform hover:scale-[1.01]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Storage Targets
            </CardTitle>
            <RiServerLine className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.storageTargetsCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Active destination targets</p>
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
          <CardTitle className="text-sm font-medium text-muted-foreground">Active Jobs</CardTitle>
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
  )
}
