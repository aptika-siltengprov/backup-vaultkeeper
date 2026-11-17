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
  fetchAppKeys,
  getBackupColumns,
  listBackupJobs,
  listStorageTargets,
  regenerateProjectTriggerToken,
  useRevokeKey,
  type App,
  type AppKeyMetadata,
  type BackupJob,
  type StorageTarget,
} from '@/features/backup'
import type { ProjectDetails } from '@/features/projects'
import { RiAddLine, RiPlayLine, RiRestartLine, RiSettings4Line } from '@remixicon/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

interface ProjectBackupsTabProps {
  project: ProjectDetails
  isArchived: boolean
  triggerOpen?: boolean
  onTriggerOpenChange?: (open: boolean) => void
}

export function ProjectBackupsTab({
  project,
  isArchived,
  triggerOpen: controlledTriggerOpen,
  onTriggerOpenChange,
}: ProjectBackupsTabProps) {
  const id = project.id
  const [subTab, setSubTab] = useState<'jobs' | 'keys'>('jobs')
  const [storageTargets, setStorageTargets] = useState<StorageTarget[]>([])
  const [keys, setKeys] = useState<AppKeyMetadata[]>([])
  const [jobs, setJobs] = useState<BackupJob[]>([])
  const [revealedToken, setRevealedToken] = useState<string | null>(null)
  const [configOpen, setConfigOpen] = useState(false)
  const [internalTriggerOpen, setInternalTriggerOpen] = useState(false)
  const [createKeyOpen, setCreateKeyOpen] = useState(false)

  const triggerOpen = controlledTriggerOpen ?? internalTriggerOpen
  const setTriggerOpen = onTriggerOpenChange ?? setInternalTriggerOpen

  const loadAll = useCallback(async () => {
    const [targets, appKeys, jobsRes] = await Promise.all([
      listStorageTargets(),
      fetchAppKeys(id),
      listBackupJobs(id),
    ])
    setStorageTargets(targets)
    setKeys(appKeys)
    setJobs(
      Array.isArray(jobsRes)
        ? jobsRes
        : ((jobsRes as unknown as { data?: BackupJob[] })?.data ?? []),
    )
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll()
  }, [loadAll])

  const {
    revokeTarget,
    revokeError,
    loading: revokeLoading,
    initiateRevoke,
    handleRevokeConfirm,
    handleRevokeDialogOpenChange,
  } = useRevokeKey<AppKeyMetadata>({
    onSuccess: () => void loadAll(),
    getAppId: () => id,
  })

  const activeTargets = useMemo(
    () => storageTargets.filter((t) => t.status === 'active'),
    [storageTargets],
  )

  const handleRegenerateToken = async () => {
    const res = await regenerateProjectTriggerToken(id)
    if (!res.success) {
      toast.error(res.error)
      return
    }
    setRevealedToken(res.data.triggerToken)
    toast.success('Trigger token generated')
    void loadAll()
  }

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
