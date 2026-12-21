import { RiLoader4Line, RiPlayLine } from '@remixicon/react'
import { Link } from '@tanstack/react-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ECOSYSTEM_LABELS, type GlobalDependencyTarget } from '../types/dependency-types'

interface GlobalDependenciesTableProps {
  targets: GlobalDependencyTarget[]
  scanningTargetId: number | null
  onScan: (target: GlobalDependencyTarget) => void
}

function renderVulnBadges(target: GlobalDependencyTarget) {
  const total = target.vulnCritical + target.vulnHigh + target.vulnMedium + target.vulnLow
  if (total === 0) {
    return <span className="text-xs text-muted-foreground">Clean</span>
  }
  return (
    <div className="flex flex-wrap gap-1">
      {target.vulnCritical > 0 && (
        <Badge variant="destructive" className="text-xs">
          {target.vulnCritical} critical
        </Badge>
      )}
      {target.vulnHigh > 0 && (
        <Badge variant="destructive" className="text-xs">
          {target.vulnHigh} high
        </Badge>
      )}
      {target.vulnMedium > 0 && (
        <Badge variant="secondary" className="text-xs">
          {target.vulnMedium} medium
        </Badge>
      )}
      {target.vulnLow > 0 && (
        <Badge variant="outline" className="text-xs">
          {target.vulnLow} low
        </Badge>
      )}
    </div>
  )
}

function formatOutdated(target: GlobalDependencyTarget): string {
  const parts: string[] = []
  if (target.outdatedMajor > 0) parts.push(`${target.outdatedMajor} major`)
  if (target.outdatedMinor > 0) parts.push(`${target.outdatedMinor} minor`)
  if (target.outdatedPatch > 0) parts.push(`${target.outdatedPatch} patch`)
  return parts.length > 0 ? parts.join(' · ') : 'Up to date'
}

export function GlobalDependenciesTable({
  targets,
  scanningTargetId,
  onScan,
}: GlobalDependenciesTableProps) {
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Target</TableHead>
            <TableHead>Project</TableHead>
            <TableHead>Ecosystem</TableHead>
            <TableHead>Vulnerabilities</TableHead>
            <TableHead>Outdated</TableHead>
            <TableHead>Last Scan</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {targets.map((target) => {
            const isScanning = scanningTargetId === target.id
            const sourceLabel = target.repoUrl ?? target.localPath ?? ''
            return (
              <TableRow key={target.id}>
                <TableCell>
                  <div className="font-medium text-sm">{target.name}</div>
                  {sourceLabel ? (
                    <div className="text-xs text-muted-foreground truncate max-w-xs">
                      {sourceLabel}
                    </div>
                  ) : null}
                </TableCell>
                <TableCell>
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: String(target.projectId) }}
                    search={{ tab: 'dependencies' }}
                    className="inline-flex items-center gap-1.5 text-sm hover:underline"
                  >
                    <span>{target.projectName}</span>
                    <Badge variant="outline" className="text-xs font-mono">
                      {target.projectKey}
                    </Badge>
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="text-xs">
                    {ECOSYSTEM_LABELS[target.ecosystem]}
                  </Badge>
                </TableCell>
                <TableCell>{renderVulnBadges(target)}</TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {formatOutdated(target)}
                </TableCell>
                <TableCell className="text-xs">
                  {target.lastScanAt ? (
                    <span
                      className={
                        target.lastScanStatus === 'failed'
                          ? 'text-destructive'
                          : 'text-muted-foreground'
                      }
                    >
                      {target.lastScanStatus ?? 'unknown'} ·{' '}
                      {new Date(target.lastScanAt).toLocaleDateString()}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Never scanned</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isScanning}
                    aria-label={`Scan ${target.name}`}
                    onClick={() => onScan(target)}
                  >
                    {isScanning ? (
                      <RiLoader4Line className="mr-1.5 size-3.5 animate-spin" />
                    ) : (
                      <RiPlayLine className="mr-1.5 size-3.5" />
                    )}
                    Scan
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
