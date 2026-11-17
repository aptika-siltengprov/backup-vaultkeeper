import {
  fetchAppKeys,
  listBackupJobs,
  listStorageTargets,
  regenerateProjectTriggerToken,
  useRevokeKey,
  type AppKeyMetadata,
  type BackupJob,
  type StorageTarget,
} from '@/features/backup'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

export function useProjectBackups(projectId: number) {
  const [storageTargets, setStorageTargets] = useState<StorageTarget[]>([])
  const [keys, setKeys] = useState<AppKeyMetadata[]>([])
  const [jobs, setJobs] = useState<BackupJob[]>([])
  const [revealedToken, setRevealedToken] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    const [targets, appKeys, jobsRes] = await Promise.all([
      listStorageTargets(),
      fetchAppKeys(projectId),
      listBackupJobs(projectId),
    ])
    setStorageTargets(targets)
    setKeys(appKeys)
    setJobs(
      Array.isArray(jobsRes)
        ? jobsRes
        : ((jobsRes as unknown as { data?: BackupJob[] })?.data ?? []),
    )
  }, [projectId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll()
  }, [loadAll])

  const revoke = useRevokeKey<AppKeyMetadata>({
    onSuccess: () => void loadAll(),
    getAppId: () => projectId,
  })

  const activeTargets = useMemo(
    () => storageTargets.filter((t) => t.status === 'active'),
    [storageTargets],
  )

  const handleRegenerateToken = useCallback(async () => {
    const res = await regenerateProjectTriggerToken(projectId)
    if (!res.success) {
      toast.error(res.error)
      return
    }
    setRevealedToken(res.data.triggerToken)
    toast.success('Trigger token generated')
    void loadAll()
  }, [loadAll, projectId])

  return {
    storageTargets,
    activeTargets,
    keys,
    jobs,
    revealedToken,
    setRevealedToken,
    loadAll,
    handleRegenerateToken,
    ...revoke,
  }
}
