import {
  fetchAppKeys,
  listBackupJobs,
  listStorageTargets,
  useRevokeKey,
  type AppKeyMetadata,
  type BackupJob,
  type StorageTarget,
} from '@/features/backup'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const ACTIVE_JOB_POLL_INTERVAL_MS = 4000

function normalizeJobsResponse(jobsRes: unknown): BackupJob[] {
  return Array.isArray(jobsRes)
    ? (jobsRes as BackupJob[])
    : ((jobsRes as { data?: BackupJob[] })?.data ?? [])
}

export function useProjectBackups(projectId: number) {
  const [storageTargets, setStorageTargets] = useState<StorageTarget[]>([])
  const [keys, setKeys] = useState<AppKeyMetadata[]>([])
  const [jobs, setJobs] = useState<BackupJob[]>([])
  const pollingInFlightRef = useRef(false)

  const loadAll = useCallback(async () => {
    const [targets, appKeys, jobsRes] = await Promise.all([
      listStorageTargets(),
      fetchAppKeys(projectId),
      listBackupJobs(projectId),
    ])
    setStorageTargets(targets)
    setKeys(appKeys)
    setJobs(normalizeJobsResponse(jobsRes))
  }, [projectId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll()
  }, [loadAll])

  const hasActiveJobs = useMemo(
    () => jobs.some((job) => job.status === 'triggered' || job.status === 'in_progress'),
    [jobs],
  )

  useEffect(() => {
    if (!hasActiveJobs) return

    const intervalId = window.setInterval(() => {
      if (pollingInFlightRef.current) return
      pollingInFlightRef.current = true
      void listBackupJobs(projectId)
        .then((jobsRes) => {
          setJobs(normalizeJobsResponse(jobsRes))
        })
        .catch(() => {
          // Ignore transient polling errors; next tick will retry
        })
        .finally(() => {
          pollingInFlightRef.current = false
        })
    }, ACTIVE_JOB_POLL_INTERVAL_MS)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [hasActiveJobs, projectId])

  const revoke = useRevokeKey<AppKeyMetadata>({
    onSuccess: () => void loadAll(),
    getAppId: () => projectId,
  })

  const activeTargets = useMemo(
    () => storageTargets.filter((t) => t.status === 'active'),
    [storageTargets],
  )

  return {
    storageTargets,
    activeTargets,
    keys,
    jobs,
    loadAll,
    ...revoke,
  }
}
