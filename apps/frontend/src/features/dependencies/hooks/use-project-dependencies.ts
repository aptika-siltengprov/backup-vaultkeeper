import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  deleteDependencyTarget,
  fetchDependencySnapshot,
  fetchDependencyTargets,
  triggerDependencyScan,
} from '../api/dependencies-api'
import type { DependencySnapshot, DependencyTarget } from '../types/dependency-types'

export function useProjectDependencies(projectId: number) {
  const [targets, setTargets] = useState<DependencyTarget[]>([])
  const [loadingTargets, setLoadingTargets] = useState(true)
  const [targetsError, setTargetsError] = useState<string | null>(null)
  const [selectedTargetId, setSelectedTargetId] = useState<number | null>(null)

  const [snapshot, setSnapshot] = useState<DependencySnapshot | null>(null)
  const [loadingSnapshot, setLoadingSnapshot] = useState(false)
  const [snapshotError, setSnapshotError] = useState<string | null>(null)
  const [scanningTargetId, setScanningTargetId] = useState<number | null>(null)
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

  useEffect(() => {
    let active = true
    fetchDependencyTargets(projectId)
      .then((items) => {
        if (!active) return
        setTargets(items)
        setTargetsError(null)
        setSelectedTargetId((prev) => {
          if (prev && items.some((t) => t.id === prev)) return prev
          return items[0]?.id ?? null
        })
      })
      .catch((err) => {
        if (!active) return
        setTargetsError(err instanceof Error ? err.message : 'Failed to load dependency targets')
      })
      .finally(() => {
        if (active) setLoadingTargets(false)
      })
    return () => {
      active = false
    }
  }, [projectId, targetsRefreshKey])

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

  useEffect(() => {
    if (effectiveSelectedTargetId === null) {
      return
    }
    let active = true
    fetchDependencySnapshot(effectiveSelectedTargetId)
      .then((data) => {
        if (!active) return
        setSnapshot(data)
        setSnapshotError(null)
      })
      .catch((err) => {
        if (!active) return
        setSnapshotError(err instanceof Error ? err.message : 'Failed to load dependency snapshot')
      })
      .finally(() => {
        if (active) setLoadingSnapshot(false)
      })
    return () => {
      active = false
    }
  }, [effectiveSelectedTargetId, snapshotRefreshKey])

  const handleScan = async (target: DependencyTarget) => {
    setScanningTargetId(target.id)
    const result = await triggerDependencyScan(target.id)
    setScanningTargetId(null)

    if (!result.success) {
      toast.error(result.error)
      return
    }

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
      const existing = map.get(pkg.name)
      map.set(pkg.name, existing === false ? false : pkg.isDev)
    }
    return map
  }, [currentSnapshot])

  const filteredVulnerabilities = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (currentSnapshot?.vulnerabilities ?? []).filter((vuln) => {
      if (severityFilter.length > 0 && !severityFilter.includes(vuln.severity)) return false
      if (scopeFilter === 'dev' || scopeFilter === 'runtime') {
        const isDev = packageScopeMap.get(vuln.packageName)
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
    scanningTargetId,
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
