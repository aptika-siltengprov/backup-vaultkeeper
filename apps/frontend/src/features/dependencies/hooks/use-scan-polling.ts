import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { fetchDependencySnapshot, triggerDependencyScan } from '../api/dependencies-api'
import type { DependencyScanStatus, DependencySnapshot } from '../types/dependency-types'

export const SNAPSHOT_POLL_INTERVAL_MS = 2000

interface UseScanPollingOptions {
  formatSuccessMessage: (targetName: string) => string
  onScanSettled: (
    targetId: number,
    status: DependencyScanStatus | null,
    snapshot?: DependencySnapshot,
  ) => void
  onScanStarted?: (targetId: number) => void
}

export function useScanPolling({
  formatSuccessMessage,
  onScanSettled,
  onScanStarted,
}: UseScanPollingOptions) {
  const [scanningTargetIds, setScanningTargetIds] = useState<Set<number>>(() => new Set())
  const pollTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map())
  const pollControllersRef = useRef<Map<number, AbortController>>(new Map())
  const unmountedRef = useRef(false)

  const formatSuccessRef = useRef(formatSuccessMessage)
  const onScanSettledRef = useRef(onScanSettled)
  const onScanStartedRef = useRef(onScanStarted)
  useEffect(() => {
    formatSuccessRef.current = formatSuccessMessage
    onScanSettledRef.current = onScanSettled
    onScanStartedRef.current = onScanStarted
  }, [formatSuccessMessage, onScanSettled, onScanStarted])

  useEffect(() => {
    unmountedRef.current = false
    const timers = pollTimersRef.current
    const controllers = pollControllersRef.current
    return () => {
      unmountedRef.current = true
      for (const timer of timers.values()) {
        clearTimeout(timer)
      }
      timers.clear()
      for (const controller of controllers.values()) {
        controller.abort()
      }
      controllers.clear()
    }
  }, [])

  const addScanningTarget = useCallback((targetId: number) => {
    setScanningTargetIds((prev) => {
      if (prev.has(targetId)) return prev
      const next = new Set(prev)
      next.add(targetId)
      return next
    })
  }, [])

  const removeScanningTarget = useCallback((targetId: number) => {
    setScanningTargetIds((prev) => {
      if (!prev.has(targetId)) return prev
      const next = new Set(prev)
      next.delete(targetId)
      return next
    })
  }, [])

  const clearTargetPolling = useCallback((targetId: number) => {
    const existingTimer = pollTimersRef.current.get(targetId)
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer)
      pollTimersRef.current.delete(targetId)
    }
    const existingController = pollControllersRef.current.get(targetId)
    if (existingController) {
      existingController.abort()
      pollControllersRef.current.delete(targetId)
    }
  }, [])

  const schedulePollRef = useRef<(targetId: number, targetName: string) => void>(() => {})

  const pollTargetSnapshot = useCallback(
    (targetId: number, targetName: string) => {
      if (unmountedRef.current) return
      clearTargetPolling(targetId)
      const controller = new AbortController()
      pollControllersRef.current.set(targetId, controller)

      fetchDependencySnapshot(targetId, controller.signal)
        .then((snapshot) => {
          if (unmountedRef.current || controller.signal.aborted) return
          pollControllersRef.current.delete(targetId)

          if (snapshot.latestScan?.status === 'running') {
            schedulePollRef.current(targetId, targetName)
            return
          }

          removeScanningTarget(targetId)
          if (snapshot.latestScan?.status === 'failed') {
            toast.error(snapshot.latestScan.errorMessage ?? 'Dependency scan failed')
          } else if (snapshot.latestScan?.status === 'success') {
            toast.success(formatSuccessRef.current(targetName))
          }
          onScanSettledRef.current(targetId, snapshot.latestScan?.status ?? null, snapshot)
        })
        .catch((err: unknown) => {
          if (unmountedRef.current || controller.signal.aborted) return
          if (err instanceof DOMException && err.name === 'AbortError') return
          pollControllersRef.current.delete(targetId)
          removeScanningTarget(targetId)
          toast.error(err instanceof Error ? err.message : 'Failed to check dependency scan status')
        })
    },
    [clearTargetPolling, removeScanningTarget],
  )

  const schedulePoll = useCallback(
    (targetId: number, targetName: string) => {
      if (unmountedRef.current) return
      clearTargetPolling(targetId)
      const timer = setTimeout(() => {
        pollTimersRef.current.delete(targetId)
        pollTargetSnapshot(targetId, targetName)
      }, SNAPSHOT_POLL_INTERVAL_MS)
      pollTimersRef.current.set(targetId, timer)
    },
    [clearTargetPolling, pollTargetSnapshot],
  )

  useEffect(() => {
    schedulePollRef.current = schedulePoll
  }, [schedulePoll])

  const ensurePolling = useCallback(
    (targetId: number, targetName: string) => {
      addScanningTarget(targetId)
      if (pollTimersRef.current.has(targetId) || pollControllersRef.current.has(targetId)) {
        return
      }
      schedulePoll(targetId, targetName)
    },
    [addScanningTarget, schedulePoll],
  )

  const triggerScan = useCallback(
    async (targetId: number, targetName: string) => {
      addScanningTarget(targetId)
      const result = await triggerDependencyScan(targetId)
      if (unmountedRef.current) return

      if (!result.success) {
        removeScanningTarget(targetId)
        toast.error(result.error)
        return
      }

      if (result.data.status === 'running') {
        schedulePoll(targetId, targetName)
        onScanStartedRef.current?.(targetId)
        return
      }

      removeScanningTarget(targetId)
      if (result.data.status === 'failed') {
        toast.error(result.data.errorMessage ?? 'Dependency scan failed')
      } else {
        toast.success(formatSuccessRef.current(targetName))
      }
      onScanSettledRef.current(targetId, result.data.status)
    },
    [addScanningTarget, removeScanningTarget, schedulePoll],
  )

  return {
    scanningTargetIds,
    ensurePolling,
    triggerScan,
  }
}
