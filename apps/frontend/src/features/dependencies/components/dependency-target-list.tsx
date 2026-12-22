import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { formatRelativeTime } from '@/lib/date'
import {
  RiCalendarScheduleLine,
  RiDeleteBinLine,
  RiEditLine,
  RiFolderLine,
  RiGitBranchLine,
  RiGitRepositoryLine,
  RiLoader2Line,
  RiPlayLine,
} from '@remixicon/react'
import { ECOSYSTEM_LABELS, SCHEDULE_LABELS, type DependencyTarget } from '../types/dependency-types'

interface DependencyTargetListProps {
  targets: DependencyTarget[]
  selectedTargetId: number | null
  scanningTargetIds: Set<number>
  isArchived: boolean
  onSelect: (targetId: number) => void
  onScan: (target: DependencyTarget) => void
  onEdit: (target: DependencyTarget) => void
  onDelete: (target: DependencyTarget) => void
}

export function DependencyTargetList({
  targets,
  selectedTargetId,
  scanningTargetIds,
  isArchived,
  onSelect,
  onScan,
  onEdit,
  onDelete,
}: DependencyTargetListProps) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {targets.map((target) => {
        const isSelected = target.id === selectedTargetId
        const isScanning = scanningTargetIds.has(target.id)
        const scan = target.latestSuccessScan
        const totalVulns = scan
          ? scan.vulnCritical + scan.vulnHigh + scan.vulnMedium + scan.vulnLow + scan.vulnUnknown
          : 0
        const totalOutdated = scan
          ? scan.outdatedMajor + scan.outdatedMinor + scan.outdatedPatch
          : 0

        return (
          <Card
            key={target.id}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            onClick={() => onSelect(target.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelect(target.id)
              }
            }}
            className={cn(
              'cursor-pointer space-y-3 p-4 transition-colors',
              isSelected ? 'border-primary bg-primary/5' : 'hover:border-primary/40',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">{target.name}</span>
                  <Badge variant="outline">{ECOSYSTEM_LABELS[target.ecosystem]}</Badge>
                  <Badge variant="outline" className="gap-1">
                    <RiCalendarScheduleLine className="size-3" />
                    {SCHEDULE_LABELS[target.schedule]}
                  </Badge>
                  {target.lastScanStatus === 'failed' && (
                    <Badge variant="destructive">Failed</Badge>
                  )}
                  {target.lastScanStatus === 'success' && (
                    <Badge variant="secondary">Scanned</Badge>
                  )}
                </div>
                <p className="flex items-center gap-1 truncate font-mono text-xs text-muted-foreground">
                  {target.sourceType === 'git' ? (
                    <>
                      <RiGitRepositoryLine className="size-3.5 shrink-0" />
                      <span className="truncate">
                        {target.repoUrl}
                        {target.subpath ? ` (${target.subpath})` : ''}
                      </span>
                    </>
                  ) : (
                    <>
                      <RiFolderLine className="size-3.5 shrink-0" />
                      <span className="truncate">
                        {target.localPath}
                        {target.subpath ? `/${target.subpath}` : ''}
                      </span>
                    </>
                  )}
                </p>
                {target.sourceType === 'git' && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <RiGitBranchLine className="size-3" />
                      {target.branch ?? 'HEAD'}
                    </span>
                    {scan?.commitSha && (
                      <Badge variant="outline" className="font-mono text-xs" title={scan.commitSha}>
                        {scan.commitSha.slice(0, 7)}
                      </Badge>
                    )}
                  </div>
                )}
              </div>

              <div
                className="flex shrink-0 items-center gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isArchived || isScanning}
                  onClick={() => onScan(target)}
                  aria-label={`Scan now ${target.name}`}
                >
                  {isScanning ? (
                    <RiLoader2Line className="size-3.5 animate-spin" />
                  ) : (
                    <RiPlayLine className="size-3.5" />
                  )}
                  Scan now
                </Button>
                {!isArchived && (
                  <>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Edit ${target.name}`}
                      onClick={() => onEdit(target)}
                    >
                      <RiEditLine className="size-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete ${target.name}`}
                      onClick={() => onDelete(target)}
                    >
                      <RiDeleteBinLine className="size-3.5 text-destructive" />
                    </Button>
                  </>
                )}
              </div>
            </div>

            {scan ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{scan.totalPackages} packages</span>
                <span>•</span>
                <span className={totalOutdated > 0 ? 'text-warning font-medium' : ''}>
                  {totalOutdated} outdated
                </span>
                <span>•</span>
                <span className={totalVulns > 0 ? 'text-destructive font-medium' : ''}>
                  {totalVulns} vulnerabilities
                </span>
                {scan.lockfileType && (
                  <>
                    <span>•</span>
                    <span className="font-mono">{scan.lockfileType}</span>
                  </>
                )}
                {target.lastScanAt && (
                  <>
                    <span>•</span>
                    <span title={target.lastScanAt}>
                      Last scan: {formatRelativeTime(target.lastScanAt)}
                    </span>
                  </>
                )}
              </div>
            ) : target.lastScanAt ? (
              <p className="text-xs text-muted-foreground" title={target.lastScanAt}>
                Last scan: {formatRelativeTime(target.lastScanAt)}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Not scanned yet</p>
            )}
          </Card>
        )
      })}
    </div>
  )
}
