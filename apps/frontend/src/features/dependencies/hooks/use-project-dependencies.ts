import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import {
  deleteDependencyTarget,
  fetchDependencySnapshot,
  fetchDependencyTargets,
} from '../api/dependencies-api'
import { useScanPolling } from './use-scan-polling'
import {
  buildPackageScopeMap,
  packageVersionKey,
  type DependencySnapshot,
  type DependencyTarget,
} from '../types/dependency-types'

export function useProjectDependencies(projectId: number, initialTargetId?: number | null) {
  const router = useRouter()
  const routerRef = useRef(router)
  useEffect(() => {
    routerRef.current = router
  }, [router])
  const [targets, setTargets] = useState<DependencyTarget[]>([])
  const [loadingTargets, setLoadingTargets] = useState(true)
  const [targetsError, setTargetsError] = useState<string | null>(null)
  const [selectedTargetId, setSelectedTargetId] = useState<number | null>(initialTargetId ?? null)

  const [snapshot, setSnapshot] = useState<DependencySnapshot | null>(null)
  const [loadingSnapshot, setLoadingSnapshot] = useState(false)
  const [snapshotError, setSnapshotError] = useState<string | null>(null)
  const [deletingTarget, setDeletingTarget] = useState<DependencyTarget | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [ecosystemFilter, setEcosystemFilter] = useState('')
  const [search, setSearch] = useState('')
  const [updateFilter, setUpdateFilter] = useState('')
  const [scopeFilter, setScopeFilter] = useState('')
  const [severityFilter, setSeverityFilter] = useState<string[]>([])

  const [targetsRefreshKey, setTargetsRefreshKey] = useState(0)
  const [snapshotRefreshKey, setSnapshotRefreshKey] = useState(0)

  const selectTarget = (targetId: number) => {
    if (targetId === selectedTargetId) return
    setSelectedTargetId(targetId)
    setSnapshot(null)
    setSnapshotError(null)
    setLoadingSnapshot(true)
  }

  const [prevInitialTargetId, setPrevInitialTargetId] = useState(initialTargetId)
  if (initialTargetId !== prevInitialTargetId) {
    setPrevInitialTargetId(initialTargetId)
    if (initialTargetId !== undefined && initialTargetId !== null) {
      setSelectedTargetId(initialTargetId)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    fetchDependencyTargets(projectId, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return
        setTargets(items)
        setTargetsError(null)
        setSelectedTargetId((prev) => {
          if (prev && items.some((t) => t.id === prev)) return prev
          if (initialTargetId && items.some((t) => t.id === initialTargetId)) {
            return initialTargetId
          }
          return items[0]?.id ?? null
        })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setTargetsError(err instanceof Error ? err.message : 'Failed to load dependency targets')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingTargets(false)
      })
    return () => {
      controller.abort()
    }
  }, [projectId, targetsRefreshKey, initialTargetId])

  const filteredTargets = useMemo(() => {
    if (!ecosystemFilter) return targets
    return targets.filter((t) => t.ecosystem === ecosystemFilter)
  }, [targets, ecosystemFilter])

  const effectiveSelectedTargetId = useMemo(() => {
    if (filteredTargets.length === 0) return null
    if (selectedTargetId !== null && filteredTargets.some((t) => t.id === selectedTargetId)) {
      return selectedTargetId
    }
    return filteredTargets[0].id
  }, [filteredTargets, selectedTargetId])

  const effectiveSelectedTargetIdRef = useRef<number | null>(effectiveSelectedTargetId)
  useEffect(() => {
    effectiveSelectedTargetIdRef.current = effectiveSelectedTargetId
  }, [effectiveSelectedTargetId])

  const { scanningTargetIds, ensurePolling, triggerScan } = useScanPolling({
    formatSuccessMessage: (targetName) => `Scan completed for "${targetName}"`,
    onScanStarted: () => {
      setTargetsRefreshKey((k) => k + 1)
      setSnapshotRefreshKey((k) => k + 1)
    },
    onScanSettled: (targetId, _status, polledSnapshot) => {
      setTargetsRefreshKey((k) => k + 1)
      if (polledSnapshot) {
        if (effectiveSelectedTargetIdRef.current === targetId) {
          setSnapshot(polledSnapshot)
          setSnapshotError(null)
        }
      } else {
        setSnapshotRefreshKey((k) => k + 1)
      }
      void routerRef.current.invalidate()
    },
  })

  useEffect(() => {
    if (effectiveSelectedTargetId === null) {
      return
    }
    const controller = new AbortController()
    fetchDependencySnapshot(effectiveSelectedTargetId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        setSnapshot(data)
        setSnapshotError(null)
        if (data.latestScan?.status === 'running') {
          ensurePolling(data.target.id, data.target.name)
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setSnapshotError(err instanceof Error ? err.message : 'Failed to load dependency snapshot')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSnapshot(false)
      })
    return () => {
      controller.abort()
    }
  }, [effectiveSelectedTargetId, snapshotRefreshKey, ensurePolling])

  const handleScan = async (target: DependencyTarget) => {
    if (target.id !== selectedTargetId) {
      selectTarget(target.id)
    }
    await triggerScan(target.id, target.name)
  }

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return
    setDeleting(true)
    const result = await deleteDependencyTarget(deletingTarget.id)
    setDeleting(false)

    if (!result.success) {
      toast.error(result.error)
      return
    }

    toast.success(`Dependency target "${deletingTarget.name}" deleted`)
    setDeletingTarget(null)
    setTargetsRefreshKey((k) => k + 1)
    void router.invalidate()
  }

  const handleTargetSaved = (saved: DependencyTarget) => {
    selectTarget(saved.id)
    setTargetsRefreshKey((k) => k + 1)
    setSnapshotRefreshKey((k) => k + 1)
    void router.invalidate()
  }

  const isSnapshotLoading =
    loadingSnapshot ||
    (effectiveSelectedTargetId !== null &&
      snapshot?.target.id !== effectiveSelectedTargetId &&
      !snapshotError)

  const currentSnapshot =
    effectiveSelectedTargetId !== null && snapshot?.target.id === effectiveSelectedTargetId
      ? snapshot
      : null

  const filteredPackages = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (currentSnapshot?.packages ?? []).filter((pkg) => {
      if (query && !pkg.name.toLowerCase().includes(query)) return false
      if (updateFilter === 'outdated' && pkg.updateType === 'none') return false
      if (updateFilter && updateFilter !== 'outdated' && pkg.updateType !== updateFilter) {
        return false
      }
      if (scopeFilter === 'dev' && !pkg.isDev) return false
      if (scopeFilter === 'runtime' && pkg.isDev) return false
      return true
    })
  }, [currentSnapshot, search, updateFilter, scopeFilter])

  const packageScopeMap = useMemo(
    () => buildPackageScopeMap(currentSnapshot?.packages ?? []),
    [currentSnapshot],
  )

  const filteredVulnerabilities = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (currentSnapshot?.vulnerabilities ?? []).filter((vuln) => {
      if (severityFilter.length > 0 && !severityFilter.includes(vuln.severity)) return false
      if (scopeFilter === 'dev' || scopeFilter === 'runtime') {
        const isDev = packageScopeMap.get(
          packageVersionKey(vuln.packageName, vuln.installedVersion),
        )
        if (isDev !== undefined) {
          if (scopeFilter === 'dev' && !isDev) return false
          if (scopeFilter === 'runtime' && isDev) return false
        }
      }
      if (
        query &&
        !vuln.packageName.toLowerCase().includes(query) &&
        !vuln.advisoryId.toLowerCase().includes(query) &&
        !(vuln.summary ?? '').toLowerCase().includes(query)
      ) {
        return false
      }
      return true
    })
  }, [currentSnapshot, search, severityFilter, scopeFilter, packageScopeMap])

  return {
    targets,
    filteredTargets,
    ecosystemFilter,
    setEcosystemFilter,
    loadingTargets,
    targetsError,
    selectedTargetId: effectiveSelectedTargetId,
    selectTarget,
    snapshot: currentSnapshot,
    loadingSnapshot: isSnapshotLoading,
    snapshotError,
    scanningTargetIds,
    deletingTarget,
    setDeletingTarget,
    deleting,
    search,
    setSearch,
    updateFilter,
    setUpdateFilter,
    scopeFilter,
    setScopeFilter,
    severityFilter,
    setSeverityFilter,
    filteredPackages,
    filteredVulnerabilities,
    handleScan,
    handleConfirmDelete,
    handleTargetSaved,
  }
}
