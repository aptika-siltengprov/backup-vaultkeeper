import { useCallback, useEffect, useMemo, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  RiAddLine,
  RiDeleteBin4Line,
  RiEdit2Line,
  RiPlayLine,
  RiRestartLine,
  RiSettings4Line,
} from '@remixicon/react'
import { toast } from 'sonner'
import { getBaseKeyColumns } from '@/components/shared/app-key-columns'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { EmptyState } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { usePageHeader } from '@/hooks/use-page-header'
import {
  deleteProject,
  getProject,
  ProjectAvatar,
  ProjectDeleteDialog,
  ProjectModal,
  type ProjectDetails,
} from '@/features/projects'
import {
  BackupConfigDialog,
  CreateKeyDialog,
  fetchAppKeys,
  getBackupColumns,
  listBackupJobs,
  listStorageTargets,
  regenerateProjectTriggerToken,
  TriggerBackupDialog,
  useRevokeKey,
  type App,
  type AppKeyMetadata,
  type BackupJob,
  type StorageTarget,
} from '@/features/backup'

export const Route = createFileRoute('/_auth/backups/projects/$projectId')({
  component: BackupProjectDetailPage,
})

function BackupProjectLoadingState() {
  return (
    <PageWrapper>
      <Skeleton className="h-8 w-48 rounded-md" />
      <div className="rounded-xl border bg-card p-6 space-y-4">
        <div className="flex items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-40 rounded-md" />
            <Skeleton className="h-4 w-60 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-4 w-full rounded-md" />
        <Skeleton className="h-4 w-3/4 rounded-md" />
      </div>
      <Skeleton className="h-10 w-28 rounded-md" />
      <div className="rounded-xl border overflow-hidden">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="border-b p-4 last:border-b-0">
            <Skeleton className="h-4 w-full rounded-md" />
          </div>
        ))}
      </div>
    </PageWrapper>
  )
}

export function BackupProjectDetailPage() {
  const { projectId } = Route.useParams()
  const navigate = useNavigate()
  const id = Number(projectId)

  const [project, setProject] = useState<ProjectDetails | null>(null)
  const [storageTargets, setStorageTargets] = useState<StorageTarget[]>([])
  const [keys, setKeys] = useState<AppKeyMetadata[]>([])
  const [jobs, setJobs] = useState<BackupJob[]>([])
  const [loading, setLoading] = useState(true)
  const [revealedToken, setRevealedToken] = useState<string | null>(null)
  const [configOpen, setConfigOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [triggerOpen, setTriggerOpen] = useState(false)
  const [createKeyOpen, setCreateKeyOpen] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [proj, targets, appKeys, jobsRes] = await Promise.all([
        getProject(id),
        listStorageTargets(),
        fetchAppKeys(id),
        listBackupJobs(id),
      ])
      setProject(proj)
      setStorageTargets(targets)
      setKeys(appKeys)
      setJobs(
        Array.isArray(jobsRes)
          ? jobsRes
          : ((jobsRes as unknown as { data?: BackupJob[] })?.data ?? []),
      )
    } finally {
      setLoading(false)
    }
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

  usePageHeader({
    title: project ? project.name : 'Backup Project',
    description: project
      ? project.url || 'Webhook URL not configured'
      : 'Manage backup configuration, keys, and jobs.',
    action: project
      ? {
          label: 'Configure Backup',
          onClick: () => setConfigOpen(true),
          variant: 'default',
          icon: <RiSettings4Line />,
        }
      : undefined,
    menuActions: project
      ? [
          {
            label: 'Edit Project',
            onClick: () => setEditOpen(true),
            icon: <RiEdit2Line />,
          },
          {
            label: 'Delete Project',
            onClick: () => setDeleteOpen(true),
            variant: 'destructive',
            icon: <RiDeleteBin4Line />,
          },
        ]
      : undefined,
  })

  if (loading && !project) {
    return <BackupProjectLoadingState />
  }

  if (!project) {
    return (
      <PageWrapper>
        <div className="p-4 text-sm text-destructive">Project not found.</div>
      </PageWrapper>
    )
  }

  const isTriggerDisabled =
    !project.url || (!project.defaultStorageTargetId && activeTargets.length === 0)

  return (
    <PageWrapper>
      {/* Project Info Header */}
      <div className="rounded-xl border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <ProjectAvatar name={project.name} logoPath={project.logoPath} size="lg" />
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
                <Badge variant="outline">{project.key}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {project.url ? project.url : 'Webhook URL not configured'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Keys Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setCreateKeyOpen(true)}>
            <RiAddLine />
            Create Key
          </Button>
          <Button variant="outline" onClick={handleRegenerateToken}>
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

      {/* Backups Section */}
      <div className="space-y-4 border-t pt-6">
        <h2 className="text-lg font-semibold tracking-tight">Backups</h2>
        <div className="flex items-center justify-between rounded-xl border bg-card p-6">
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

      <BackupConfigDialog
        open={configOpen}
        onOpenChange={setConfigOpen}
        project={project}
        storageTargets={storageTargets}
        onSuccess={() => void loadAll()}
      />

      <ProjectModal
        open={editOpen}
        onOpenChange={setEditOpen}
        project={project}
        onSuccess={() => void loadAll()}
      />

      <ProjectDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        projectName={project.name}
        onConfirm={async () => {
          await deleteProject(project.id)
          void navigate({ to: '/backups/projects' })
        }}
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

      <CreateKeyDialog appId={id} open={createKeyOpen} onOpenChange={setCreateKeyOpen} />
    </PageWrapper>
  )
}
