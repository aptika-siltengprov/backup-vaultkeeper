import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  DependencyScan,
  DependencySnapshot,
  DependencyTarget,
} from '../types/dependency-types'
import { SNAPSHOT_POLL_INTERVAL_MS, useScanPolling } from './use-scan-polling'

function makeTarget(id: number, name: string): DependencyTarget {
  return {
    id,
    projectId: 1,
    name,
    sourceType: 'local',
    ecosystem: 'node',
    repoUrl: null,
    branch: null,
    gitCredentialId: null,
    localPath: `/srv/${name.toLowerCase()}`,
    subpath: null,
    schedule: 'manual',
    lastScanAt: null,
    lastScanStatus: null,
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
    latestScan: null,
    latestSuccessScan: null,
  }
}

function makeScan(
  id: number,
  targetId: number,
  status: 'running' | 'success' | 'failed',
  errorMessage: string | null = null,
): DependencyScan {
  return {
    id,
    targetId,
    status,
    triggerType: 'manual',
    commitSha: null,
    lockfileType: status === 'success' ? 'pnpm-lock.yaml' : null,
    totalPackages: 10,
    directPackages: 3,
    outdatedMajor: 0,
    outdatedMinor: 0,
    outdatedPatch: 0,
    vulnCritical: 0,
    vulnHigh: 0,
    vulnMedium: 0,
    vulnLow: 0,
    vulnUnknown: 0,
    errorMessage,
    startedAt: '2026-12-20T10:00:00.000Z',
    finishedAt: status === 'running' ? null : '2026-12-20T10:00:05.000Z',
  }
}

function makeSnapshot(target: DependencyTarget, scan: DependencyScan): DependencySnapshot {
  return {
    target,
    latestScan: scan,
    latestSuccessScan: scan.status === 'success' ? scan : null,
    packages: [],
    vulnerabilities: [],
    scans: [scan],
  }
}

describe('useScanPolling (injected adapters)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('triggers a running scan, polls until success, notifies, settles, and invalidates router', async () => {
    const target = makeTarget(10, 'Frontend')
    const snapshots = [
      makeSnapshot(target, makeScan(1, 10, 'running')),
      makeSnapshot(target, makeScan(1, 10, 'success')),
    ]
    const fetchSnapshot = vi.fn(() => Promise.resolve(snapshots.shift()!))
    const triggerScan = vi.fn(() =>
      Promise.resolve({ success: true as const, data: makeScan(1, 10, 'running') }),
    )
    const notify = { success: vi.fn(), error: vi.fn() }
    const onScanStarted = vi.fn()
    const onScanSettled = vi.fn()
    const invalidateRouter = vi.fn()

    const { result } = renderHook(() =>
      useScanPolling({
        formatSuccessMessage: (name) => `Done: ${name}`,
        onScanStarted,
        onScanSettled,
        invalidateRouter,
        adapters: { fetchSnapshot, triggerScan, notify },
      }),
    )

    await act(async () => {
      await result.current.triggerScan(10, 'Frontend')
    })

    expect(result.current.scanningTargetIds.has(10)).toBe(true)
    expect(onScanStarted).toHaveBeenCalledWith(10)
    expect(notify.success).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SNAPSHOT_POLL_INTERVAL_MS)
    })
    expect(fetchSnapshot).toHaveBeenCalledTimes(1)
    expect(result.current.scanningTargetIds.has(10)).toBe(true)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SNAPSHOT_POLL_INTERVAL_MS)
    })
    expect(fetchSnapshot).toHaveBeenCalledTimes(2)
    expect(result.current.scanningTargetIds.has(10)).toBe(false)
    expect(notify.success).toHaveBeenCalledWith('Done: Frontend')
    expect(notify.error).not.toHaveBeenCalled()
    expect(onScanSettled).toHaveBeenCalledWith(10, 'success', expect.objectContaining({ target }))
    expect(invalidateRouter).toHaveBeenCalledTimes(1)
  })

  it('handles triggerScan API failure without starting polling', async () => {
    const fetchSnapshot = vi.fn()
    const triggerScan = vi.fn(() =>
      Promise.resolve({ success: false as const, error: 'Already running' }),
    )
    const notify = { success: vi.fn(), error: vi.fn() }
    const onScanSettled = vi.fn()

    const { result } = renderHook(() =>
      useScanPolling({
        formatSuccessMessage: (name) => `Done: ${name}`,
        onScanSettled,
        adapters: { fetchSnapshot, triggerScan, notify },
      }),
    )

    await act(async () => {
      await result.current.triggerScan(10, 'Frontend')
    })

    expect(result.current.scanningTargetIds.has(10)).toBe(false)
    expect(notify.error).toHaveBeenCalledWith('Already running')
    expect(fetchSnapshot).not.toHaveBeenCalled()
    expect(onScanSettled).not.toHaveBeenCalled()
  })

  it('ensurePolling deduplicates concurrent calls and notifies error on failed snapshot', async () => {
    const target = makeTarget(20, 'API')
    const fetchSnapshot = vi.fn(() =>
      Promise.resolve(makeSnapshot(target, makeScan(2, 20, 'failed', 'OSV down'))),
    )
    const notify = { success: vi.fn(), error: vi.fn() }
    const onScanSettled = vi.fn()
    const invalidateRouter = vi.fn()

    const { result } = renderHook(() =>
      useScanPolling({
        formatSuccessMessage: (name) => `Done: ${name}`,
        onScanSettled,
        invalidateRouter,
        adapters: { fetchSnapshot, notify },
      }),
    )

    act(() => {
      result.current.ensurePolling(20, 'API')
      result.current.ensurePolling(20, 'API')
    })

    expect(result.current.scanningTargetIds.has(20)).toBe(true)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SNAPSHOT_POLL_INTERVAL_MS)
    })

    expect(fetchSnapshot).toHaveBeenCalledTimes(1)
    expect(result.current.scanningTargetIds.has(20)).toBe(false)
    expect(notify.error).toHaveBeenCalledWith('OSV down')
    expect(onScanSettled).toHaveBeenCalledWith(20, 'failed', expect.objectContaining({ target }))
    expect(invalidateRouter).toHaveBeenCalledTimes(1)
  })
})
