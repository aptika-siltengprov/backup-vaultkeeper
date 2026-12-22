import { EmptyState } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { DependencyPackage, DependencyUpdateType } from '../types/dependency-types'

interface DependencyPackagesTableProps {
  packages: DependencyPackage[]
}

function updateBadgeVariant(
  updateType: DependencyUpdateType,
): 'destructive' | 'secondary' | 'outline' {
  if (updateType === 'major') return 'destructive'
  if (updateType === 'minor' || updateType === 'patch') return 'secondary'
  return 'outline'
}

export function DependencyPackagesTable({ packages }: DependencyPackagesTableProps) {
  if (packages.length === 0) {
    return <EmptyState message="No matching packages" className="rounded-lg border border-dashed" />
  }

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Package</TableHead>
            <TableHead>Scope</TableHead>
            <TableHead>Installed</TableHead>
            <TableHead>Latest</TableHead>
            <TableHead>Update</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {packages.map((pkg) => (
            <TableRow key={pkg.id}>
              <TableCell className="font-mono text-xs font-medium">{pkg.name}</TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{pkg.isDirect ? 'direct' : 'transitive'}</Badge>
                  {pkg.isDev && <Badge variant="secondary">dev</Badge>}
                </div>
              </TableCell>
              <TableCell className="font-mono text-xs">{pkg.currentVersion}</TableCell>
              <TableCell className="font-mono text-xs text-muted-foreground">
                {pkg.latestVersion ?? '—'}
              </TableCell>
              <TableCell>
                {pkg.updateType !== 'none' ? (
                  <Badge variant={updateBadgeVariant(pkg.updateType)} className="capitalize">
                    {pkg.updateType}
                  </Badge>
                ) : !pkg.isDirect || pkg.latestVersion === null ? (
                  <span className="text-xs text-muted-foreground">—</span>
                ) : (
                  <span className="text-xs text-muted-foreground">Up to date</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
