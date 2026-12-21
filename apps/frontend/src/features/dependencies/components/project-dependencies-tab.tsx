import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { FilterPill } from '@/components/shared/filter-pill'
import { ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RiAddLine, RiBox3Line, RiHistoryLine, RiShieldLine } from '@remixicon/react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  deleteDependencyTarget,
  fetchDependencySnapshot,
  fetchDependencyTargets,
  triggerDependencyScan,
} from '../api/dependencies-api'
import type { DependencySnapshot, DependencyTarget } from '../types/dependency-types'
import { DependencyPackagesTable } from './dependency-packages-table'
import { DependencyScanHistory } from './dependency-scan-history'
import { DependencyTargetDialog } from './dependency-target-dialog'
import { DependencyTargetList } from './dependency-target-list'
import { DependencyVulnerabilitiesList } from './dependency-vulnerabilities-list'

interface ProjectDependenciesTabProps {
  projectId: number
  isArchived?: boolean
  createDialogOpen?: boolean
  onCreateDialogOpenChange?: (open: boolean) => void
}

const UPDATE_OPTIONS = [
  { value: 'outdated', label: 'Outdated only' },
  { value: 'major', label: 'Major' },
  { value: 'minor', label: 'Minor' },
  { value: 'patch', label: 'Patch' },
  { value: 'none', label: 'Up to date' },
]

const SCOPE_OPTIONS = [
  { value: 'runtime', label: 'Runtime' },
  { value: 'dev', label: 'Dev' },
]

const SEVERITY_OPTIONS = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'unknown', label: 'Unknown' },
]

export function ProjectDependenciesTab({
  projectId,
  isArchived = false,
  createDialogOpen,
  onCreateDialogOpenChange,
}: ProjectDependenciesTabProps) {
  const [targets, setTargets] = useState<DependencyTarget[]>([])
  const [loadingTargets, setLoadingTargets] = useState(true)
  const [targetsError, setTargetsError] = useState<string | null>(null)
  const [selectedTargetId, setSelectedTargetId] = useState<number | null>(null)

  const [snapshot, setSnapshot] = useState<DependencySnapshot | null>(null)
  const [loadingSnapshot, setLoadingSnapshot] = useState(false)
  const [snapshotError, setSnapshotError] = useState<string | null>(null)
  const [scanningTargetId, setScanningTargetId] = useState<number | null>(null)

  const [internalDialogOpen, setInternalDialogOpen] = useState(false)
  const [editingTarget, setEditingTarget] = useState<DependencyTarget | null>(null)
  const [deletingTarget, setDeletingTarget] = useState<DependencyTarget | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [search, setSearch] = useState('')
  const [updateFilter, setUpdateFilter] = useState('')
  const [scopeFilter, setScopeFilter] = useState('')
  const [severityFilter, setSeverityFilter] = useState<string[]>([])

  const [targetsRefreshKey, setTargetsRefreshKey] = useState(0)
  const [snapshotRefreshKey, setSnapshotRefreshKey] = useState(0)

  const dialogOpen = createDialogOpen ?? internalDialogOpen
  const setDialogOpen = (open: boolean) => {
    if (onCreateDialogOpenChange) onCreateDialogOpenChange(open)
    else setInternalDialogOpen(open)
    if (!open) setEditingTarget(null)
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

  useEffect(() => {
    if (selectedTargetId === null) {
      return
    }
    let active = true
    fetchDependencySnapshot(selectedTargetId)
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
  }, [selectedTargetId, snapshotRefreshKey])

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

    setSelectedTargetId(target.id)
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

  const filteredPackages = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (snapshot?.packages ?? []).filter((pkg) => {
      if (query && !pkg.name.toLowerCase().includes(query)) return false
      if (updateFilter === 'outdated' && pkg.updateType === 'none') return false
      if (updateFilter && updateFilter !== 'outdated' && pkg.updateType !== updateFilter) {
        return false
      }
      if (scopeFilter === 'dev' && !pkg.isDev) return false
      if (scopeFilter === 'runtime' && pkg.isDev) return false
      return true
    })
  }, [snapshot, search, updateFilter, scopeFilter])

  const filteredVulnerabilities = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (snapshot?.vulnerabilities ?? []).filter((vuln) => {
      if (severityFilter.length > 0 && !severityFilter.includes(vuln.severity)) return false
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
  }, [snapshot, search, severityFilter])

  if (loadingTargets) {
    return <TableSkeleton />
  }

  if (targetsError) {
    return <ErrorState message={targetsError} />
  }

  return (
    <div className="space-y-6">
      {isArchived && (
        <div
          role="note"
          className="rounded-lg border border-border bg-muted/50 px-4 py-2 text-xs text-muted-foreground"
        >
          This project is archived. Dependency tracking is read-only until the project is restored.
        </div>
      )}

      {targets.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-12 text-center">
          <p className="text-sm font-medium">No dependency targets configured</p>
          <p className="max-w-md text-xs text-muted-foreground">
            Add a local Node dependency target to check for outdated packages and known
            vulnerabilities.
          </p>
          {!isArchived && (
            <Button
              size="sm"
              onClick={() => {
                setEditingTarget(null)
                setDialogOpen(true)
              }}
            >
              <RiAddLine className="size-4" />
              Add Target
            </Button>
          )}
        </div>
      ) : (
        <>
          <DependencyTargetList
            targets={targets}
            selectedTargetId={selectedTargetId}
            scanningTargetId={scanningTargetId}
            isArchived={isArchived}
            onSelect={setSelectedTargetId}
            onScan={(t) => void handleScan(t)}
            onEdit={(t) => {
              setEditingTarget(t)
              setDialogOpen(true)
            }}
            onDelete={setDeletingTarget}
          />

          {selectedTargetId !== null && (
            <div className="space-y-4">
              {snapshot?.latestScan?.status === 'failed' && snapshot.latestScan.errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
                >
                  Last scan failed: {snapshot.latestScan.errorMessage}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <SearchFilterPill
                  value={search}
                  onChange={setSearch}
                  placeholder="Search packages or advisories..."
                />
                <FilterPill
                  mode="single"
                  title="Update"
                  value={updateFilter}
                  onChange={setUpdateFilter}
                  options={UPDATE_OPTIONS}
                  searchable={false}
                />
                <FilterPill
                  mode="single"
                  title="Scope"
                  value={scopeFilter}
                  onChange={setScopeFilter}
                  options={SCOPE_OPTIONS}
                  searchable={false}
                />
                <FilterPill
                  title="Severity"
                  value={severityFilter}
                  onChange={setSeverityFilter}
                  options={SEVERITY_OPTIONS}
                  searchable={false}
                />
              </div>

              {loadingSnapshot ? (
                <TableSkeleton />
              ) : snapshotError ? (
                <ErrorState message={snapshotError} />
              ) : (
                <Tabs defaultValue="vulnerabilities" className="space-y-4">
                  <TabsList>
                    <TabsTrigger className="data-active:bg-background!" value="vulnerabilities">
                      <RiShieldLine className="size-4" />
                      Vulnerabilities ({filteredVulnerabilities.length})
                    </TabsTrigger>
                    <TabsTrigger className="data-active:bg-background!" value="packages">
                      <RiBox3Line className="size-4" />
                      Packages ({filteredPackages.length})
                    </TabsTrigger>
                    <TabsTrigger className="data-active:bg-background!" value="history">
                      <RiHistoryLine className="size-4" />
                      History ({snapshot?.scans.length ?? 0})
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="vulnerabilities">
                    <DependencyVulnerabilitiesList vulnerabilities={filteredVulnerabilities} />
                  </TabsContent>
                  <TabsContent value="packages">
                    <DependencyPackagesTable packages={filteredPackages} />
                  </TabsContent>
                  <TabsContent value="history">
                    <DependencyScanHistory scans={snapshot?.scans ?? []} />
                  </TabsContent>
                </Tabs>
              )}
            </div>
          )}
        </>
      )}

      <DependencyTargetDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        projectId={projectId}
        target={editingTarget}
        onSaved={(saved) => {
          setSelectedTargetId(saved.id)
          setTargetsRefreshKey((k) => k + 1)
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        onOpenChange={(open) => {
          if (!open) setDeletingTarget(null)
        }}
        title="Delete Dependency Target"
        description={`Delete "${deletingTarget?.name ?? ''}" and its scan history?`}
        confirmText="Delete"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
