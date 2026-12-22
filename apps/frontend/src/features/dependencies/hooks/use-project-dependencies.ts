import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import {
  deleteDependencyTarget,
  fetchDependencySnapshot,
  fetchDependencyTargets,
  triggerDependencyScan,
} from '../api/dependencies-api'
import type { DependencySnapshot, DependencyTarget } from '../types/dependency-types'

const SNAPSHOT_POLL_INTERVAL_MS = 2000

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
  const [scanningTargetIds, setScanningTargetIds] = useState<Set<number>>(() => new Set())
  const [deletingTarget, setDeletingTarget] = useState<DependencyTarget | null>(null)
  const [deleting, setDeleting] = useState(false)
  const pollingTargetsRef = useRef<Set<number>>(new Set())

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
          pollingTargetsRef.current.add(data.target.id)
          addScanningTarget(data.target.id)
        } else if (pollingTargetsRef.current.has(data.target.id)) {
          pollingTargetsRef.current.delete(data.target.id)
          removeScanningTarget(data.target.id)
          if (data.latestScan?.status === 'failed') {
            toast.error(data.latestScan.errorMessage ?? 'Dependency scan failed')
          } else if (data.latestScan?.status === 'success') {
            toast.success(`Scan completed for "${data.target.name}"`)
          }
          setTargetsRefreshKey((k) => k + 1)
          void routerRef.current.invalidate()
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
  }, [effectiveSelectedTargetId, snapshotRefreshKey])

  const isSelectedScanRunning =
    effectiveSelectedTargetId !== null &&
    snapshot?.target.id === effectiveSelectedTargetId &&
    snapshot.latestScan?.status === 'running'

  useEffect(() => {
    if (!isSelectedScanRunning) {
      return
    }
    const timer = setTimeout(() => {
      setSnapshotRefreshKey((k) => k + 1)
    }, SNAPSHOT_POLL_INTERVAL_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [isSelectedScanRunning, snapshot])

  const handleScan = async (target: DependencyTarget) => {
    addScanningTarget(target.id)
    const result = await triggerDependencyScan(target.id)

    if (!result.success) {
      removeScanningTarget(target.id)
      toast.error(result.error)
      return
    }

    if (result.data.status === 'running') {
      pollingTargetsRef.current.add(target.id)
      if (target.id !== selectedTargetId) {
        selectTarget(target.id)
      }
      setTargetsRefreshKey((k) => k + 1)
      setSnapshotRefreshKey((k) => k + 1)
      return
    }

    removeScanningTarget(target.id)
    if (result.data.status === 'failed') {
      toast.error(result.data.errorMessage ?? 'Dependency scan failed')
    } else {
      toast.success(`Scan completed for "${target.name}"`)
    }

    if (target.id !== selectedTargetId) {
      selectTarget(target.id)
    }
    setTargetsRefreshKey((k) => k + 1)
    setSnapshotRefreshKey((k) => k + 1)
    void router.invalidate()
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

  const packageScopeMap = useMemo(() => {
    const map = new Map<string, boolean>()
    for (const pkg of currentSnapshot?.packages ?? []) {
      const key = `${pkg.name}@${pkg.currentVersion}`
      const existing = map.get(key)
      map.set(key, existing === false ? false : pkg.isDev)
    }
    return map
  }, [currentSnapshot])

  const filteredVulnerabilities = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (currentSnapshot?.vulnerabilities ?? []).filter((vuln) => {
      if (severityFilter.length > 0 && !severityFilter.includes(vuln.severity)) return false
      if (scopeFilter === 'dev' || scopeFilter === 'runtime') {
        const isDev = packageScopeMap.get(`${vuln.packageName}@${vuln.installedVersion}`)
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
