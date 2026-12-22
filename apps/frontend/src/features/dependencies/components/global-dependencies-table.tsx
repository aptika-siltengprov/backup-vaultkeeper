import { useMemo } from 'react'
import { RiLoader4Line, RiPlayLine } from '@remixicon/react'
import { Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '@/components/shared/data-table'
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ECOSYSTEM_LABELS, type GlobalDependencyTarget } from '../types/dependency-types'

interface GlobalDependenciesTableProps {
  targets: GlobalDependencyTarget[]
  scanningTargetIds: Set<number>
  onScan: (target: GlobalDependencyTarget) => void
}

function getVulnTotal(target: GlobalDependencyTarget): number {
  return (
    target.vulnCritical + target.vulnHigh + target.vulnMedium + target.vulnLow + target.vulnUnknown
  )
}

function renderVulnBadges(target: GlobalDependencyTarget) {
  if (getVulnTotal(target) === 0) {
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
      {target.vulnUnknown > 0 && (
        <Badge variant="outline" className="text-xs">
          {target.vulnUnknown} unknown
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
  scanningTargetIds,
  onScan,
}: GlobalDependenciesTableProps) {
  const columns = useMemo<ColumnDef<GlobalDependencyTarget>[]>(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Target" />,
        cell: ({ row }) => {
          const target = row.original
          const sourceLabel = target.repoUrl ?? target.localPath ?? ''
          return (
            <div>
              <Link
                to="/projects/$projectId"
                params={{ projectId: String(target.projectId) }}
                search={{ tab: 'dependencies', targetId: target.id }}
                className="font-medium text-sm hover:underline"
              >
                {target.name}
              </Link>
              {sourceLabel ? (
                <div className="text-xs text-muted-foreground truncate max-w-xs">{sourceLabel}</div>
              ) : null}
            </div>
          )
        },
      },
      {
        accessorKey: 'projectName',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Project" />,
        cell: ({ row }) => {
          const target = row.original
          return (
            <Link
              to="/projects/$projectId"
              params={{ projectId: String(target.projectId) }}
              search={{ tab: 'dependencies' }}
              className="inline-flex items-center gap-2 text-sm hover:underline"
            >
              <span>{target.projectName}</span>
              <Badge variant="outline" className="text-xs font-mono">
                {target.projectKey}
              </Badge>
            </Link>
          )
        },
      },
      {
        accessorKey: 'ecosystem',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Ecosystem" />,
        cell: ({ row }) => (
          <Badge variant="secondary" className="text-xs">
            {ECOSYSTEM_LABELS[row.original.ecosystem]}
          </Badge>
        ),
      },
      {
        id: 'vulnerabilities',
        accessorFn: (row) => getVulnTotal(row),
        header: ({ column }) => <DataTableColumnHeader column={column} title="Vulnerabilities" />,
        cell: ({ row }) => renderVulnBadges(row.original),
      },
      {
        id: 'outdated',
        accessorFn: (row) => row.outdatedMajor + row.outdatedMinor + row.outdatedPatch,
        header: ({ column }) => <DataTableColumnHeader column={column} title="Outdated" />,
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">{formatOutdated(row.original)}</span>
        ),
      },
      {
        accessorKey: 'lastScanAt',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Last Scan" />,
        cell: ({ row }) => {
          const target = row.original
          return target.lastScanAt ? (
            <span
              className={
                target.lastScanStatus === 'failed'
                  ? 'text-xs text-destructive'
                  : 'text-xs text-muted-foreground'
              }
            >
              {target.lastScanStatus ?? 'unknown'} ·{' '}
              {new Date(target.lastScanAt).toLocaleDateString()}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Never scanned</span>
          )
        },
      },
      {
        id: 'actions',
        enableSorting: false,
        cell: ({ row }) => {
          const target = row.original
          const isScanning = scanningTargetIds.has(target.id)
          return (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isScanning}
              aria-label={`Scan ${target.name}`}
              onClick={() => onScan(target)}
            >
              {isScanning ? (
                <RiLoader4Line className="mr-2 size-3.5 animate-spin" />
              ) : (
                <RiPlayLine className="mr-2 size-3.5" />
              )}
              Scan
            </Button>
          )
        },
      },
    ],
    [scanningTargetIds, onScan],
  )

  return <DataTable columns={columns} data={targets} actionMode="normal" />
}
