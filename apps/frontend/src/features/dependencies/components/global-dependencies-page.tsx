import { useEffect, useRef, useState } from 'react'
import { RiKey2Line } from '@remixicon/react'
import { useRouter } from '@tanstack/react-router'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { usePageHeader } from '@/hooks/use-page-header'
import { fetchGlobalDependenciesOverview } from '../api/dependencies-api'
import { useScanPolling } from '../hooks/use-scan-polling'
import { getOutdatedTotal, getVulnerabilityTotal } from '../lib/dependency-metrics'
import type {
  GlobalDependenciesFilter,
  GlobalDependenciesOverview,
  GlobalDependencyTarget,
} from '../types/dependency-types'
import { GitCredentialsDialog } from './git-credentials-dialog'
import { GlobalDependenciesFilters } from './global-dependencies-filters'
import { GlobalDependenciesTable } from './global-dependencies-table'

const SEARCH_DEBOUNCE_MS = 250

interface GlobalDependenciesPageProps {
  initialOverviewPromise?: Promise<GlobalDependenciesOverview>
}

function isEmptyFilter(filter: GlobalDependenciesFilter): boolean {
  return !filter.ecosystem && !filter.projectId && !filter.severity && !filter.search?.trim()
}

export function GlobalDependenciesPage({ initialOverviewPromise }: GlobalDependenciesPageProps) {
  const router = useRouter()

  const [filter, setFilter] = useState<GlobalDependenciesFilter>({})
  const [debouncedSearch, setDebouncedSearch] = useState<string | undefined>(undefined)
  const [overview, setOverview] = useState<GlobalDependenciesOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [credentialsOpen, setCredentialsOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const initialPromiseRef = useRef(initialOverviewPromise)
  const hasFetchedLiveRef = useRef(false)

  const { scanningTargetIds, ensurePolling, triggerScan } = useScanPolling({
    formatSuccessMessage: (targetName) => `Scanned ${targetName}`,
    invalidateRouter: () => router.invalidate(),
    onScanSettled: () => {
      setRefreshKey((k) => k + 1)
    },
  })

  useEffect(() => {
    if (!overview) return
    for (const target of overview.targets) {
      if (target.lastScanStatus === 'running') {
        ensurePolling(target.id, target.name)
      }
    }
  }, [overview, ensurePolling])

  useEffect(() => {
    const nextSearch = filter.search?.trim() || undefined
    if (nextSearch === debouncedSearch) return
    const timer = setTimeout(() => {
      setDebouncedSearch(nextSearch)
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [filter.search, debouncedSearch])

  usePageHeader({
    title: 'Dependencies',
    description: 'Monitor outdated packages and vulnerabilities across all active projects',
    action: {
      label: 'Git Credentials',
      icon: <RiKey2Line className="size-4" />,
      variant: 'outline',
      onClick: () => setCredentialsOpen(true),
    },
  })

  useEffect(() => {
    const effectiveFilter: GlobalDependenciesFilter = {
      ecosystem: filter.ecosystem,
      projectId: filter.projectId,
      severity: filter.severity,
      search: debouncedSearch,
    }
    const controller = new AbortController()
    let request: Promise<GlobalDependenciesOverview>
    if (
      initialPromiseRef.current &&
      !hasFetchedLiveRef.current &&
      refreshKey === 0 &&
      isEmptyFilter(effectiveFilter)
    ) {
      request = initialPromiseRef.current
    } else {
      hasFetchedLiveRef.current = true
      request = fetchGlobalDependenciesOverview(effectiveFilter, controller.signal)
    }

    request
      .then((data) => {
        if (controller.signal.aborted) return
        setError(null)
        setOverview(data)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError('Failed to load dependency overview.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [filter.ecosystem, filter.projectId, filter.severity, debouncedSearch, refreshKey])

  const handleScan = (target: GlobalDependencyTarget) => {
    void triggerScan(target.id, target.name)
  }

  const totals = overview?.totals
  const totalVulns = totals ? getVulnerabilityTotal(totals) : 0
  const totalOutdated = totals ? getOutdatedTotal(totals) : 0

  return (
    <PageWrapper>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <GlobalDependenciesFilters
          filter={filter}
          projects={overview?.projects ?? []}
          onChange={setFilter}
        />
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
        <TableSkeleton />
      ) : error ? (
        <ErrorState message={error} />
      ) : !overview || overview.targets.length === 0 ? (
        <EmptyState message="No dependency targets found." />
      ) : (
        <GlobalDependenciesTable
          targets={overview.targets}
          scanningTargetIds={scanningTargetIds}
          onScan={(target) => void handleScan(target)}
        />
      )}

      <GitCredentialsDialog open={credentialsOpen} onOpenChange={setCredentialsOpen} />
    </PageWrapper>
  )
}
