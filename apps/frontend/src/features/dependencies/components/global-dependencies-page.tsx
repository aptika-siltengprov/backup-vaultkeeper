import { useEffect, useRef, useState } from 'react'
import { RiKey2Line } from '@remixicon/react'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { usePageHeader } from '@/hooks/use-page-header'
import {
  fetchDependencySnapshot,
  fetchGlobalDependenciesOverview,
  triggerDependencyScan,
} from '../api/dependencies-api'
import type {
  GlobalDependenciesFilter,
  GlobalDependenciesOverview,
  GlobalDependencyTarget,
} from '../types/dependency-types'
import { GitCredentialsDialog } from './git-credentials-dialog'
import { GlobalDependenciesFilters } from './global-dependencies-filters'
import { GlobalDependenciesTable } from './global-dependencies-table'

const SEARCH_DEBOUNCE_MS = 250
const SNAPSHOT_POLL_INTERVAL_MS = 2000

interface GlobalDependenciesPageProps {
  initialOverviewPromise?: Promise<GlobalDependenciesOverview>
}

function isEmptyFilter(filter: GlobalDependenciesFilter): boolean {
  return !filter.ecosystem && !filter.projectId && !filter.severity && !filter.search?.trim()
}

export function GlobalDependenciesPage({ initialOverviewPromise }: GlobalDependenciesPageProps) {
  const router = useRouter()
  const routerRef = useRef(router)
  useEffect(() => {
    routerRef.current = router
  }, [router])

  const [filter, setFilter] = useState<GlobalDependenciesFilter>({})
  const [debouncedSearch, setDebouncedSearch] = useState<string | undefined>(undefined)
  const [overview, setOverview] = useState<GlobalDependenciesOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [scanningTargetIds, setScanningTargetIds] = useState<Set<number>>(() => new Set())
  const [credentialsOpen, setCredentialsOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const initialPromiseRef = useRef(initialOverviewPromise)
  const hasFetchedLiveRef = useRef(false)
  const pollTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map())
  const pollControllersRef = useRef<Map<number, AbortController>>(new Map())
  const unmountedRef = useRef(false)

  useEffect(() => {
    unmountedRef.current = false
    const timers = pollTimersRef.current
    const controllers = pollControllersRef.current
    return () => {
      unmountedRef.current = true
      for (const timer of timers.values()) {
        clearTimeout(timer)
      }
      timers.clear()
      for (const controller of controllers.values()) {
        controller.abort()
      }
      controllers.clear()
    }
  }, [])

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

  const addScanningTarget = (targetId: number) => {
    setScanningTargetIds((prev) => {
      if (prev.has(targetId)) return prev
      const next = new Set(prev)
      next.add(targetId)
      return next
    })
  }

  const removeScanningTarget = (targetId: number) => {
    setScanningTargetIds((prev) => {
      if (!prev.has(targetId)) return prev
      const next = new Set(prev)
      next.delete(targetId)
      return next
    })
  }

  const clearTargetPolling = (targetId: number) => {
    const existingTimer = pollTimersRef.current.get(targetId)
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer)
      pollTimersRef.current.delete(targetId)
    }
    const existingController = pollControllersRef.current.get(targetId)
    if (existingController) {
      existingController.abort()
      pollControllersRef.current.delete(targetId)
    }
  }

  const pollTargetSnapshot = (target: GlobalDependencyTarget) => {
    if (unmountedRef.current) return
    clearTargetPolling(target.id)
    const controller = new AbortController()
    pollControllersRef.current.set(target.id, controller)

    fetchDependencySnapshot(target.id, controller.signal)
      .then((snapshot) => {
        if (unmountedRef.current || controller.signal.aborted) return
        pollControllersRef.current.delete(target.id)

        if (snapshot.latestScan?.status === 'running') {
          const timer = setTimeout(() => {
            pollTimersRef.current.delete(target.id)
            pollTargetSnapshot(target)
          }, SNAPSHOT_POLL_INTERVAL_MS)
          pollTimersRef.current.set(target.id, timer)
          return
        }

        removeScanningTarget(target.id)
        if (snapshot.latestScan?.status === 'failed') {
          toast.error(snapshot.latestScan.errorMessage ?? 'Dependency scan failed')
        } else if (snapshot.latestScan?.status === 'success') {
          toast.success(`Scanned ${target.name}`)
        }
        setRefreshKey((k) => k + 1)
        void routerRef.current.invalidate()
      })
      .catch((err: unknown) => {
        if (unmountedRef.current || controller.signal.aborted) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        pollControllersRef.current.delete(target.id)
        removeScanningTarget(target.id)
        toast.error(err instanceof Error ? err.message : 'Failed to check dependency scan status')
      })
  }

  const handleScan = async (target: GlobalDependencyTarget) => {
    addScanningTarget(target.id)
    const result = await triggerDependencyScan(target.id)
    if (unmountedRef.current) return

    if (!result.success) {
      removeScanningTarget(target.id)
      toast.error(result.error)
      return
    }

    if (result.data.status === 'running') {
      clearTargetPolling(target.id)
      const timer = setTimeout(() => {
        pollTimersRef.current.delete(target.id)
        pollTargetSnapshot(target)
      }, SNAPSHOT_POLL_INTERVAL_MS)
      pollTimersRef.current.set(target.id, timer)
      return
    }

    removeScanningTarget(target.id)
    if (result.data.status === 'failed') {
      toast.error(result.data.errorMessage ?? 'Dependency scan failed')
    } else {
      toast.success(`Scanned ${target.name}`)
    }
    setRefreshKey((k) => k + 1)
    void routerRef.current.invalidate()
  }

  const totals = overview?.totals
  const totalVulns = totals
    ? totals.vulnCritical +
      totals.vulnHigh +
      totals.vulnMedium +
      totals.vulnLow +
      totals.vulnUnknown
    : 0
  const totalOutdated = totals
    ? totals.outdatedMajor + totals.outdatedMinor + totals.outdatedPatch
    : 0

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
