import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { FilterPill } from '@/components/shared/filter-pill'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RiAddLine, RiBox3Line, RiHistoryLine, RiKey2Line, RiShieldLine } from '@remixicon/react'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { deleteDependencyTarget } from '../api/dependencies-api'
import { useProjectDependencies } from '../hooks/use-project-dependencies'
import { ECOSYSTEM_OPTIONS, type DependencyTarget } from '../types/dependency-types'
import { DependencyFiltersBar } from './dependency-filters-bar'
import { DependencyPackagesTable } from './dependency-packages-table'
import { DependencyScanHistory } from './dependency-scan-history'
import { DependencyTargetDialog } from './dependency-target-dialog'
import { DependencyTargetList } from './dependency-target-list'
import { DependencyVulnerabilitiesList } from './dependency-vulnerabilities-list'
import { GitCredentialsDialog } from './git-credentials-dialog'

interface ProjectDependenciesTabProps {
  projectId: number
  isArchived?: boolean
  initialTargetId?: number
  createDialogOpen?: boolean
  onCreateDialogOpenChange?: (open: boolean) => void
}

export function ProjectDependenciesTab({
  projectId,
  isArchived = false,
  initialTargetId,
  createDialogOpen,
  onCreateDialogOpenChange,
}: ProjectDependenciesTabProps) {
  const router = useRouter()
  const deps = useProjectDependencies(projectId, initialTargetId)
  const [internalDialogOpen, setInternalDialogOpen] = useState(false)
  const [editingTarget, setEditingTarget] = useState<DependencyTarget | null>(null)
  const [deletingTarget, setDeletingTarget] = useState<DependencyTarget | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [credentialsDialogOpen, setCredentialsDialogOpen] = useState(false)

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
    deps.refreshTargets()
    void router.invalidate()
  }

  const dialogOpen = createDialogOpen ?? internalDialogOpen
  const setDialogOpen = (open: boolean) => {
    if (onCreateDialogOpenChange) onCreateDialogOpenChange(open)
    else setInternalDialogOpen(open)
    if (!open) setEditingTarget(null)
  }

  if (deps.loadingTargets) {
    return <TableSkeleton />
  }

  if (deps.targetsError) {
    return <ErrorState message={deps.targetsError} />
  }

  const gitCredentialsButton = (
    <Button size="sm" variant="outline" onClick={() => setCredentialsDialogOpen(true)}>
      <RiKey2Line className="size-4" />
      Git Credentials
    </Button>
  )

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

      {deps.targets.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-10 text-center">
          <p className="text-sm font-medium">No dependency targets configured</p>
          <p className="max-w-md text-xs text-muted-foreground">
            Add a Git or local Go, PHP, or Node dependency target to check for outdated packages and
            known vulnerabilities.
          </p>
          {!isArchived && (
            <div className="flex flex-wrap items-center justify-center gap-2">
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
              {gitCredentialsButton}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <FilterPill
              mode="single"
              title="Ecosystem"
              value={deps.ecosystemFilter}
              onChange={deps.setEcosystemFilter}
              options={ECOSYSTEM_OPTIONS}
              searchable={false}
            />
            {!isArchived && gitCredentialsButton}
          </div>

          {deps.filteredTargets.length === 0 ? (
            <EmptyState
              message="No dependency targets match the selected ecosystem filter."
              className="rounded-lg border border-dashed py-8"
            />
          ) : (
            <DependencyTargetList
              targets={deps.filteredTargets}
              selectedTargetId={deps.selectedTargetId}
              scanningTargetIds={deps.scanningTargetIds}
              isArchived={isArchived}
              onSelect={deps.selectTarget}
              onScan={(t) => void deps.handleScan(t)}
              onEdit={(t) => {
                setEditingTarget(t)
                setDialogOpen(true)
              }}
              onDelete={setDeletingTarget}
            />
          )}

          {deps.selectedTargetId !== null && (
            <div className="space-y-4">
              {deps.snapshot?.latestScan?.status === 'failed' &&
                deps.snapshot.latestScan.errorMessage && (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
                  >
                    Last scan failed: {deps.snapshot.latestScan.errorMessage}
                  </div>
                )}

              <DependencyFiltersBar filters={deps.filters} onChange={deps.setFilters} />

              {deps.loadingSnapshot ? (
                <TableSkeleton />
              ) : deps.snapshotError ? (
                <ErrorState message={deps.snapshotError} />
              ) : (
                <Tabs defaultValue="vulnerabilities" className="space-y-4">
                  <TabsList>
                    <TabsTrigger className="data-active:bg-background!" value="vulnerabilities">
                      <RiShieldLine className="size-4" />
                      Vulnerabilities ({deps.filteredVulnerabilities.length})
                    </TabsTrigger>
                    <TabsTrigger className="data-active:bg-background!" value="packages">
                      <RiBox3Line className="size-4" />
                      Packages ({deps.filteredPackages.length})
                    </TabsTrigger>
                    <TabsTrigger className="data-active:bg-background!" value="history">
                      <RiHistoryLine className="size-4" />
                      History ({deps.snapshot?.scans.length ?? 0})
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="vulnerabilities">
                    <DependencyVulnerabilitiesList
                      vulnerabilities={deps.filteredVulnerabilities}
                      packageScopeMap={deps.packageScopeMap}
                    />
                  </TabsContent>
                  <TabsContent value="packages">
                    <DependencyPackagesTable packages={deps.filteredPackages} />
                  </TabsContent>
                  <TabsContent value="history">
                    <DependencyScanHistory scans={deps.snapshot?.scans ?? []} />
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
        onSaved={deps.handleTargetSaved}
      />

      <GitCredentialsDialog open={credentialsDialogOpen} onOpenChange={setCredentialsDialogOpen} />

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
