import { useMemo } from 'react'
import { EmptyState } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { RiExternalLinkLine } from '@remixicon/react'
import {
  buildPackageScopeMap,
  packageVersionKey,
  type DependencyPackage,
  type DependencySeverity,
  type DependencyVulnerability,
} from '../types/dependency-types'

interface DependencyVulnerabilitiesListProps {
  vulnerabilities: DependencyVulnerability[]
  packages?: DependencyPackage[]
}

function severityVariant(severity: DependencySeverity): 'destructive' | 'secondary' | 'outline' {
  if (severity === 'critical' || severity === 'high') return 'destructive'
  if (severity === 'medium') return 'secondary'
  return 'outline'
}

export function DependencyVulnerabilitiesList({
  vulnerabilities,
  packages = [],
}: DependencyVulnerabilitiesListProps) {
  const scopeByPackageVersion = useMemo(() => buildPackageScopeMap(packages), [packages])

  if (vulnerabilities.length === 0) {
    return (
      <EmptyState message="No vulnerabilities found" className="rounded-lg border border-dashed" />
    )
  }

  return (
    <div className="space-y-3">
      {vulnerabilities.map((vuln) => {
        const isDev = scopeByPackageVersion.get(
          packageVersionKey(vuln.packageName, vuln.installedVersion),
        )
        return (
          <Card key={vuln.id} className="space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={severityVariant(vuln.severity)} className="uppercase">
                  {vuln.severity}
                </Badge>
                {isDev !== undefined && (
                  <Badge variant="outline" className="text-xs">
                    {isDev ? 'dev' : 'runtime'}
                  </Badge>
                )}
                <span className="font-mono text-xs font-semibold">{vuln.advisoryId}</span>
                {vuln.aliases.map((alias) => (
                  <Badge key={alias} variant="outline" className="font-mono text-[11px]">
                    {alias}
                  </Badge>
                ))}
              </div>
              {vuln.referenceUrl && (
                <a
                  href={vuln.referenceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  Advisory
                  <RiExternalLinkLine className="size-3.5" />
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-mono text-foreground">{vuln.packageName}</span>
              <span>installed:</span>
              <span className="font-mono">{vuln.installedVersion}</span>
              {vuln.fixedVersion && (
                <>
                  <span>•</span>
                  <span>fixed in:</span>
                  <span className="font-mono text-success">{vuln.fixedVersion}</span>
                </>
              )}
            </div>

            {vuln.summary && <p className="text-xs text-muted-foreground">{vuln.summary}</p>}
          </Card>
        )
      })}
    </div>
  )
}
