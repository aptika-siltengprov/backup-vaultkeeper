import { EmptyState } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { formatRelativeTime } from '@/lib/date'
import type { DependencyScan } from '../types/dependency-types'

interface DependencyScanHistoryProps {
  scans: DependencyScan[]
}

export function DependencyScanHistory({ scans }: DependencyScanHistoryProps) {
  if (scans.length === 0) {
    return <EmptyState message="No scans yet" className="rounded-lg border border-dashed" />
  }

  return (
    <div className="space-y-2">
      {scans.map((scan) => {
        const totalVulns =
          scan.vulnCritical + scan.vulnHigh + scan.vulnMedium + scan.vulnLow + scan.vulnUnknown
        const totalOutdated = scan.outdatedMajor + scan.outdatedMinor + scan.outdatedPatch

        return (
          <Card key={scan.id} className="space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    scan.status === 'failed'
                      ? 'destructive'
                      : scan.status === 'success'
                        ? 'secondary'
                        : 'outline'
                  }
                  className="capitalize"
                >
                  {scan.status}
                </Badge>
                <Badge variant="outline" className="capitalize">
                  {scan.triggerType}
                </Badge>
                {scan.commitSha && (
                  <Badge variant="outline" className="font-mono text-xs" title={scan.commitSha}>
                    {scan.commitSha.slice(0, 7)}
                  </Badge>
                )}
                {scan.lockfileType && (
                  <span className="font-mono text-xs text-muted-foreground">
                    {scan.lockfileType}
                  </span>
                )}
              </div>
              <span className="text-xs text-muted-foreground">
                {formatRelativeTime(scan.finishedAt ?? scan.startedAt)}
              </span>
            </div>

            {scan.status === 'success' && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{scan.totalPackages} total</span>
                <span>•</span>
                <span>{scan.directPackages} direct</span>
                <span>•</span>
                <span>{totalOutdated} outdated</span>
                <span>•</span>
                <span>{totalVulns} vulnerabilities</span>
              </div>
            )}

            {scan.errorMessage && (
              <p role="alert" className="text-xs text-destructive">
                {scan.errorMessage}
              </p>
            )}
          </Card>
        )
      })}
    </div>
  )
}
