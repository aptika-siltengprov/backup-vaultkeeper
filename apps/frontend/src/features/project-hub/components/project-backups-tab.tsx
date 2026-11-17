import { getBaseKeyColumns } from '@/components/shared/app-key-columns'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { EmptyState } from '@/components/shared/placeholder-states'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  BackupConfigDialog,
  CreateKeyDialog,
  TriggerBackupDialog,
  getBackupColumns,
  type App,
  type AppKeyMetadata,
} from '@/features/backup'
import type { ProjectDetails } from '@/features/projects'
import { RiAddLine, RiPlayLine, RiRestartLine, RiSettings4Line } from '@remixicon/react'
import { useState } from 'react'
import { useProjectBackups } from '../hooks/use-project-backups'

interface ProjectBackupsTabProps {
  project: ProjectDetails
  isArchived: boolean
  view?: 'jobs' | 'keys'
  onViewChange?: (view: 'jobs' | 'keys') => void
  triggerOpen?: boolean
  onTriggerOpenChange?: (open: boolean) => void
}

export function ProjectBackupsTab({
  project,
  isArchived,
  view,
  onViewChange,
  triggerOpen: controlledTriggerOpen,
  onTriggerOpenChange,
}: ProjectBackupsTabProps) {
  const id = project.id
  const [internalSubTab, setInternalSubTab] = useState<'jobs' | 'keys'>('jobs')
  const subTab = view ?? internalSubTab
  const setSubTab = onViewChange ?? setInternalSubTab
  const [configOpen, setConfigOpen] = useState(false)
  const [internalTriggerOpen, setInternalTriggerOpen] = useState(false)
  const [createKeyOpen, setCreateKeyOpen] = useState(false)

  const triggerOpen = controlledTriggerOpen ?? internalTriggerOpen
  const setTriggerOpen = onTriggerOpenChange ?? setInternalTriggerOpen

  const {
    storageTargets,
    activeTargets,
    keys,
    jobs,
    revealedToken,
    loadAll,
    handleRegenerateToken,
    revokeTarget,
    revokeError,
    loading: revokeLoading,
    initiateRevoke,
    handleRevokeConfirm,
    handleRevokeDialogOpenChange,
  } = useProjectBackups(id)

  const isTriggerDisabled =
    isArchived || !project.url || (!project.defaultStorageTargetId && activeTargets.length === 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={subTab} onValueChange={(v) => setSubTab(v as 'jobs' | 'keys')}>
          <TabsList>
            <TabsTrigger value="jobs">Jobs</TabsTrigger>
            <TabsTrigger value="keys">Keys</TabsTrigger>
          </TabsList>
        </Tabs>

        <Button
          variant="outline"
          size="sm"
          disabled={isArchived}
          onClick={() => setConfigOpen(true)}
        >
          <RiSettings4Line className="h-4 w-4" />
          Configure Backup
        </Button>
      </div>

      {subTab === 'jobs' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border bg-card p-5">
            <div className="space-y-1">
              <p className="text-sm font-medium">Trigger Backup</p>
              <p className="text-xs text-muted-foreground">
                {project.url
                  ? 'Manually command this project to start a backup run.'
                  : 'Configure a webhook URL first to enable manual backup triggers.'}
              </p>
            </div>
            <Button onClick={() => setTriggerOpen(true)} disabled={isTriggerDisabled}>
              <RiPlayLine className="h-4 w-4" />
              Trigger Backup
            </Button>
          </div>

          {jobs.length === 0 ? (
            <EmptyState message="No backup history yet." className="rounded-xl" />
          ) : (
            <DataTable
              columns={getBackupColumns(id, () => void loadAll())}
              data={jobs}
              actionMode="sticky"
            />
          )}
        </div>
      )}

      {subTab === 'keys' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={isArchived} onClick={() => setCreateKeyOpen(true)}>
              <RiAddLine />
              Create Key
            </Button>
            <Button variant="outline" disabled={isArchived} onClick={handleRegenerateToken}>
              <RiRestartLine />
              {project.hasTriggerToken ? 'Regenerate Trigger Token' : 'Generate Trigger Token'}
            </Button>
          </div>

          {revealedToken && (
            <div className="rounded-xl border bg-muted p-4 font-mono text-sm break-all">
              {revealedToken}
            </div>
          )}

          <ConfirmDialog
            open={revokeTarget !== null}
            onOpenChange={handleRevokeDialogOpenChange}
            title="Revoke Key"
            description={`Are you sure you want to revoke the key labeled '${revokeTarget?.label ?? ''}'? The project using this key will no longer be able to authenticate.`}
            confirmText="Revoke"
            onConfirm={handleRevokeConfirm}
            error={revokeError}
            loading={revokeLoading}
          />

          {keys.length === 0 ? (
            <EmptyState message="No keys yet" className="rounded-xl" />
          ) : (
            <DataTable
              columns={getBaseKeyColumns<AppKeyMetadata>((key) => {
                initiateRevoke(key)
              })}
              data={keys}
              searchableColumns={['label']}
            />
          )}
        </div>
      )}

      <BackupConfigDialog
        open={configOpen}
        onOpenChange={setConfigOpen}
        project={project}
        storageTargets={storageTargets}
        onSuccess={() => void loadAll()}
      />

      <TriggerBackupDialog
        app={project as unknown as App}
        activeTargets={activeTargets}
        open={triggerOpen}
        onOpenChange={setTriggerOpen}
        onSuccess={() => {
          setTriggerOpen(false)
          void loadAll()
        }}
      />

      <CreateKeyDialog
        appId={id}
        open={createKeyOpen}
        onOpenChange={(open) => {
          setCreateKeyOpen(open)
          if (!open) void loadAll()
        }}
      />
    </div>
  )
}
