import { useCallback, useEffect, useState } from 'react'
import { RiKey2Line } from '@remixicon/react'
import { toast } from 'sonner'
import { EmptyState, ErrorState } from '@/components/shared/placeholder-states'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { usePageHeader } from '@/hooks/use-page-header'
import { fetchGlobalDependenciesOverview, triggerDependencyScan } from '../api/dependencies-api'
import type {
  GlobalDependenciesFilter,
  GlobalDependenciesOverview,
  GlobalDependencyTarget,
} from '../types/dependency-types'
import { GitCredentialsDialog } from './git-credentials-dialog'
import { GlobalDependenciesFilters } from './global-dependencies-filters'
import { GlobalDependenciesTable } from './global-dependencies-table'

export function GlobalDependenciesPage() {
  const [filter, setFilter] = useState<GlobalDependenciesFilter>({})
  const [overview, setOverview] = useState<GlobalDependenciesOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [scanningTargetId, setScanningTargetId] = useState<number | null>(null)
  const [credentialsOpen, setCredentialsOpen] = useState(false)

  usePageHeader({
    title: 'Dependencies',
    description: 'Monitor outdated packages and vulnerabilities across all active projects',
  })

  const loadOverview = useCallback(async (activeFilter: GlobalDependenciesFilter) => {
    setError(null)
    try {
      const data = await fetchGlobalDependenciesOverview(activeFilter)
      setOverview(data)
    } catch {
      setError('Failed to load dependency overview.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    fetchGlobalDependenciesOverview(filter, controller.signal)
      .then((data) => {
        if (!active) return
        setError(null)
        setOverview(data)
      })
      .catch((err: unknown) => {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError('Failed to load dependency overview.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [filter])

  const handleScan = async (target: GlobalDependencyTarget) => {
    setScanningTargetId(target.id)
    const result = await triggerDependencyScan(target.id)
    setScanningTargetId(null)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(`Scanned ${target.name}`)
    await loadOverview(filter)
  }

  const totals = overview?.totals
  const totalVulns = totals
    ? totals.vulnCritical + totals.vulnHigh + totals.vulnMedium + totals.vulnLow
    : 0
  const totalOutdated = totals
    ? totals.outdatedMajor + totals.outdatedMinor + totals.outdatedPatch
    : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <GlobalDependenciesFilters
          filter={filter}
          projects={overview?.projects ?? []}
          onChange={setFilter}
        />
        <Button type="button" variant="outline" onClick={() => setCredentialsOpen(true)}>
          <RiKey2Line className="mr-1.5 size-4" />
          Git Credentials
        </Button>
      </div>

      {totals ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Active Targets
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="total-targets">
                {totals.targetCount}
              </div>
              <p className="text-xs text-muted-foreground">
                across {totals.projectCount} active{' '}
                {totals.projectCount === 1 ? 'project' : 'projects'}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Vulnerabilities
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="total-vulns">
                {totalVulns}
              </div>
              <p className="text-xs text-muted-foreground">
                {totals.vulnCritical} critical · {totals.vulnHigh} high
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Outdated Packages
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="total-outdated">
                {totalOutdated}
              </div>
              <p className="text-xs text-muted-foreground">
                {totals.outdatedMajor} major · {totals.outdatedMinor} minor · {totals.outdatedPatch}{' '}
                patch
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : !overview || overview.targets.length === 0 ? (
        <EmptyState message="No dependency targets found." />
      ) : (
        <GlobalDependenciesTable
          targets={overview.targets}
          scanningTargetId={scanningTargetId}
          onScan={(target) => void handleScan(target)}
        />
      )}

      <GitCredentialsDialog open={credentialsOpen} onOpenChange={setCredentialsOpen} />
    </div>
  )
}
