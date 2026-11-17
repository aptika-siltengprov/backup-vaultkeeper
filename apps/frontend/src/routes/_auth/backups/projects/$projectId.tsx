import { useCallback, useEffect, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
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
  listBackupJobs,
  listStorageTargets,
  regenerateProjectTriggerToken,
  revokeAppKey,
  TriggerBackupDialog,
  type AppKeyMetadata,
  type BackupFileVerification,
  type BackupJob,
  type StorageTarget,
} from '@/features/backup'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const Route = createFileRoute('/_auth/backups/projects/$projectId')({
  component: BackupProjectDetailPage,
})

export function BackupProjectDetailPage() {
  const { projectId } = Route.useParams()
  const navigate = useNavigate()
  const id = Number(projectId)

  const [project, setProject] = useState<ProjectDetails | null>(null)
  const [storageTargets, setStorageTargets] = useState<StorageTarget[]>([])
  const [keys, setKeys] = useState<AppKeyMetadata[]>([])
  const [jobs, setJobs] = useState<BackupJob[]>([])
  const [verifications, setVerifications] = useState<BackupFileVerification[]>([])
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
      const [proj, targets, appKeys, jobsRes, verifs] = await Promise.all([
        getProject(id),
        listStorageTargets(),
        fetchAppKeys(id),
        listBackupJobs(id),
        Promise.resolve([] as BackupFileVerification[]),
      ])
      setProject(proj)
      setStorageTargets(targets)
      setKeys(appKeys)
      setJobs(
        Array.isArray(jobsRes)
          ? jobsRes
          : ((jobsRes as unknown as { data?: BackupJob[] })?.data ?? []),
      )
      setVerifications(verifs)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll()
  }, [loadAll])

  const handleRevokeKey = async (keyId: number) => {
    await revokeAppKey({ appId: id, keyId })
    void loadAll()
  }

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

  if (loading && !project) {
    return <div className="p-4 text-sm text-muted-foreground">Loading project...</div>
  }

  if (!project) {
    return <div className="p-4 text-sm text-destructive">Project not found.</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ProjectAvatar name={project.name} logoPath={project.logoPath} size="md" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold">{project.name}</h1>
              <Badge variant="outline">{project.key}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {project.url ? project.url : 'Webhook URL not configured'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setConfigOpen(true)}>
            Configure Backup
          </Button>
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            Edit Project
          </Button>
          <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
            Delete
          </Button>
          <Button disabled={!project.url} onClick={() => setTriggerOpen(true)}>
            Trigger Backup
          </Button>
        </div>
      </div>

      {!project.url && (
        <p className="text-sm text-muted-foreground">
          Configure a webhook URL first to enable manual backup triggers.
        </p>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Trigger Token</CardTitle>
          <Button size="sm" variant="outline" onClick={handleRegenerateToken}>
            {project.hasTriggerToken ? 'Regenerate Trigger Token' : 'Generate Trigger Token'}
          </Button>
        </CardHeader>
        <CardContent>
          {revealedToken ? (
            <div className="rounded-md border bg-muted p-3 font-mono text-sm break-all">
              {revealedToken}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {project.hasTriggerToken
                ? 'Trigger token is configured.'
                : 'No trigger token generated yet.'}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Backup Keys</CardTitle>
          <Button size="sm" onClick={() => setCreateKeyOpen(true)}>
            Create Backup Key
          </Button>
        </CardHeader>
        <CardContent>
          {keys.length === 0 ? (
            <p className="text-sm text-muted-foreground">No backup keys yet.</p>
          ) : (
            <ul className="space-y-2">
              {keys.map((k) => (
                <li key={k.id} className="flex items-center justify-between rounded border p-2">
                  <div>
                    <span className="font-medium">{k.label}</span>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">
                      {k.keyPrefix}...
                    </span>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => void handleRevokeKey(k.id)}>
                    Revoke
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Backup Jobs ({jobs.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {jobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No backup jobs recorded.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {jobs.map((job) => (
                <li key={job.id} className="flex items-center justify-between rounded border p-2">
                  <span>
                    #{job.id} — {job.status}
                  </span>
                  <span className="text-muted-foreground">{job.createdAt}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Verification Logs ({verifications.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {verifications.length === 0 ? (
            <p className="text-sm text-muted-foreground">No verification logs recorded.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {verifications.map((v) => (
                <li key={v.id} className="flex items-center justify-between rounded border p-2">
                  <span>
                    #{v.id} — {v.status}
                  </span>
                  <span className="text-muted-foreground">{v.verifiedAt}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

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
          await deleteProject(id)
          void navigate({ to: '/backups/projects' })
        }}
      />

      <TriggerBackupDialog
        open={triggerOpen}
        onOpenChange={setTriggerOpen}
        app={project as never}
        activeTargets={storageTargets}
        onSuccess={() => void loadAll()}
      />

      <CreateKeyDialog open={createKeyOpen} onOpenChange={setCreateKeyOpen} appId={id} />
    </div>
  )
}
