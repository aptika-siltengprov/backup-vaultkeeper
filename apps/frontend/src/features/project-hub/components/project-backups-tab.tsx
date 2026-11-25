import { getBaseKeyColumns } from '@/components/shared/app-key-columns'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { EmptyState } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  BackupConfigDialog,
  CreateKeyDialog,
  RegenerateTriggerDialog,
  TriggerBackupDialog,
  getBackupColumns,
  type App,
  type AppKeyMetadata,
} from '@/features/backup'
import type { ProjectDetails } from '@/features/projects'
import { RiAddLine, RiRestartLine } from '@remixicon/react'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { useProjectBackups } from '../hooks/use-project-backups'

interface ProjectBackupsTabProps {
  project: ProjectDetails
  isArchived: boolean
  overdue?: boolean
  overdueSince?: string | null
  verificationStatus?: 'success' | 'failed' | null
  verifiedAt?: string | null
  configOpen?: boolean
  onConfigOpenChange?: (open: boolean) => void
  triggerOpen?: boolean
  onTriggerOpenChange?: (open: boolean) => void
}

export function ProjectBackupsTab({
  project,
  isArchived,
  overdue,
  overdueSince,
  verificationStatus,
  verifiedAt,
  configOpen: controlledConfigOpen,
  onConfigOpenChange,
  triggerOpen: controlledTriggerOpen,
  onTriggerOpenChange,
}: ProjectBackupsTabProps) {
  const router = useRouter()
  const id = project.id
  const [internalConfigOpen, setInternalConfigOpen] = useState(false)
  const [internalTriggerOpen, setInternalTriggerOpen] = useState(false)
  const [createKeyOpen, setCreateKeyOpen] = useState(false)
  const [regenerateOpen, setRegenerateOpen] = useState(false)

  const configOpen = controlledConfigOpen ?? internalConfigOpen
  const setConfigOpen = onConfigOpenChange ?? setInternalConfigOpen
  const triggerOpen = controlledTriggerOpen ?? internalTriggerOpen
  const setTriggerOpen = onTriggerOpenChange ?? setInternalTriggerOpen

  const {
    storageTargets,
    activeTargets,
    keys,
    jobs,
    loadAll,
    revokeTarget,
    revokeError,
    loading: revokeLoading,
    initiateRevoke,
    handleRevokeConfirm,
    handleRevokeDialogOpenChange,
  } = useProjectBackups(id)

  return (
    <div className="space-y-6">
      {verificationStatus === 'failed' && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          Latest backup verification failed
          {verifiedAt ? ` (${new Date(verifiedAt).toLocaleString()})` : ''}. Verify or re-run the
          backup to restore verification health.
        </div>
      )}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">Keys</h3>
            {overdue && (
              <Badge
                variant="destructive"
                title={overdueSince ? `Overdue since ${overdueSince}` : undefined}
              >
                Overdue Backup
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={'secondary'}
              disabled={isArchived}
              onClick={() => setCreateKeyOpen(true)}
            >
              <RiAddLine />
              Create Key
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={isArchived}
              onClick={() => setRegenerateOpen(true)}
            >
              <RiRestartLine />
              {project.hasTriggerToken ? 'Regenerate Trigger Token' : 'Generate Trigger Token'}
            </Button>
          </div>
        </div>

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
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-semibold">Jobs</h3>
        {jobs.length === 0 ? (
          <EmptyState message="No backup history yet." className="rounded-xl" />
        ) : (
          <DataTable
            columns={getBackupColumns(id, () => void loadAll())}
            data={jobs}
            actionMode="sticky"
          />
        )}
      </section>

      <BackupConfigDialog
        open={configOpen}
        onOpenChange={setConfigOpen}
        project={project}
        storageTargets={storageTargets}
        onSuccess={() => {
          void loadAll()
          void router.invalidate()
        }}
      />

      <RegenerateTriggerDialog appId={id} open={regenerateOpen} onOpenChange={setRegenerateOpen} />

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
