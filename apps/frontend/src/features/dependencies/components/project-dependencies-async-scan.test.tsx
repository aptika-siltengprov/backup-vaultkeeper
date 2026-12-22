import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  DependencyScan,
  DependencySnapshot,
  DependencyTarget,
} from '../types/dependency-types'

const mockFetchTargets = vi.fn()
const mockFetchSnapshot = vi.fn()
const mockCreateTarget = vi.fn()
const mockUpdateTarget = vi.fn()
const mockDeleteTarget = vi.fn()
const mockTriggerScan = vi.fn()
const mockToastSuccess = vi.fn()
const mockToastError = vi.fn()
const mockInvalidate = vi.fn()

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}))

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ invalidate: mockInvalidate }),
}))

vi.mock('../api/dependencies-api', () => ({
  fetchDependencyTargets: (...args: unknown[]) => mockFetchTargets(...args),
  fetchDependencySnapshot: (...args: unknown[]) => mockFetchSnapshot(...args),
  createDependencyTarget: (...args: unknown[]) => mockCreateTarget(...args),
  updateDependencyTarget: (...args: unknown[]) => mockUpdateTarget(...args),
  deleteDependencyTarget: (...args: unknown[]) => mockDeleteTarget(...args),
  triggerDependencyScan: (...args: unknown[]) => mockTriggerScan(...args),
}))

const { ProjectDependenciesTab } = await import('./project-dependencies-tab')

const makeTarget = (id: number, name: string): DependencyTarget => ({
  id,
  projectId: 1,
  name,
  sourceType: 'local',
  ecosystem: 'node',
  repoUrl: null,
  branch: null,
  gitCredentialId: null,
  localPath: `/workspace/${name.toLowerCase()}`,
  subpath: null,
  schedule: 'manual',
  lastScanAt: null,
  lastScanStatus: null,
  createdAt: '2026-12-20T09:00:00.000Z',
  updatedAt: '2026-12-20T09:00:00.000Z',
  latestScan: null,
  latestSuccessScan: null,
})

const makeScan = (
  id: number,
  targetId: number,
  status: 'running' | 'success' | 'failed',
  errorMessage: string | null = null,
): DependencyScan => ({
  id,
  targetId,
  status,
  triggerType: 'manual',
  commitSha: null,
  lockfileType: status === 'success' ? 'pnpm-lock.yaml' : null,
  totalPackages: status === 'success' ? 5 : 0,
  directPackages: status === 'success' ? 2 : 0,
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
  finishedAt: status === 'running' ? null : '2026-12-20T10:00:04.000Z',
})

const makeSnapshot = (target: DependencyTarget, scan: DependencyScan): DependencySnapshot => ({
  target,
  latestScan: scan,
  latestSuccessScan: scan.status === 'success' ? scan : null,
  packages: [],
  vulnerabilities: [],
  scans: [scan],
})

async function flushMicrotasks(ticks = 6) {
  await act(async () => {
    for (let i = 0; i < ticks; i += 1) {
      await Promise.resolve()
    }
  })
}

describe('ProjectDependenciesTab — async 202 manual scans & polling', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    mockInvalidate.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('tracks independent per-target scanning spinners using a Set<number>', async () => {
    const targetA = makeTarget(10, 'Frontend')
    const targetB = makeTarget(20, 'Worker')

    let resolveA!: (val: { success: true; data: DependencyScan }) => void
    let resolveB!: (val: { success: true; data: DependencyScan }) => void
    mockTriggerScan
      .mockReturnValueOnce(
        new Promise((res) => {
          resolveA = res
        }),
      )
      .mockReturnValueOnce(
        new Promise((res) => {
          resolveB = res
        }),
      )

    mockFetchTargets.mockResolvedValue([targetA, targetB])
    mockFetchSnapshot.mockResolvedValue(makeSnapshot(targetA, makeScan(1, 10, 'success')))

    render(<ProjectDependenciesTab projectId={1} />)
    await flushMicrotasks()

    const scanBtnA = screen.getByRole('button', { name: /scan now frontend/i })
    const scanBtnB = screen.getByRole('button', { name: /scan now worker/i })

    fireEvent.click(scanBtnA)
    fireEvent.click(scanBtnB)

    // Both targets independently disabled/spinning simultaneously
    expect(scanBtnA).toBeDisabled()
    expect(scanBtnB).toBeDisabled()

    // Resolving A and B into running keeps both spinning independently
    mockFetchSnapshot.mockResolvedValue(makeSnapshot(targetA, makeScan(2, 10, 'running')))
    resolveA({ success: true, data: makeScan(2, 10, 'running') })
    resolveB({ success: true, data: makeScan(3, 20, 'running') })
    await flushMicrotasks()

    expect(scanBtnA).toBeDisabled()
    expect(scanBtnB).toBeDisabled()
  })

  it('polls /snapshot every 2s while running, stops on success, shows toast, refreshes targets, and invalidates router', async () => {
    const target = makeTarget(10, 'Frontend')
    const initialSuccess = makeScan(1, 10, 'success')
    const runningScan = makeScan(2, 10, 'running')
    const finishedScan = makeScan(2, 10, 'success')

    mockFetchTargets.mockResolvedValue([target])
    mockFetchSnapshot
      .mockResolvedValueOnce(makeSnapshot(target, initialSuccess))
      .mockResolvedValueOnce(makeSnapshot(target, runningScan))
      .mockResolvedValueOnce(makeSnapshot(target, runningScan))
      .mockResolvedValueOnce(makeSnapshot(target, finishedScan))
    mockTriggerScan.mockResolvedValueOnce({ success: true, data: runningScan })

    render(<ProjectDependenciesTab projectId={1} />)
    await flushMicrotasks()

    expect(mockFetchSnapshot).toHaveBeenCalledTimes(1)
    const targetCallsBefore = mockFetchTargets.mock.calls.length

    fireEvent.click(screen.getByRole('button', { name: /scan now frontend/i }))
    await flushMicrotasks()

    // Immediate refresh picked up running scan
    expect(mockFetchSnapshot).toHaveBeenCalledTimes(2)

    // After 2s -> polls snapshot (still running)
    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    await flushMicrotasks()
    expect(mockFetchSnapshot).toHaveBeenCalledTimes(3)
    expect(mockToastSuccess).not.toHaveBeenCalled()

    // After another 2s -> polls snapshot (reaches success)
    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    await flushMicrotasks()
    expect(mockFetchSnapshot).toHaveBeenCalledTimes(4)
    expect(mockToastSuccess).toHaveBeenCalledWith('Scan completed for "Frontend"')
    expect(mockFetchTargets.mock.calls.length).toBeGreaterThan(targetCallsBefore)
    expect(mockInvalidate).toHaveBeenCalled()

    // After terminal state, advancing timers should NOT trigger more polls
    const snapshotCallsAfterDone = mockFetchSnapshot.mock.calls.length
    await act(async () => {
      vi.advanceTimersByTime(6000)
    })
    await flushMicrotasks()
    expect(mockFetchSnapshot).toHaveBeenCalledTimes(snapshotCallsAfterDone)
  })

  it('shows failure toast and stops polling when polled snapshot reaches failed', async () => {
    const target = makeTarget(10, 'Frontend')
    const runningScan = makeScan(5, 10, 'running')
    const failedScan = makeScan(5, 10, 'failed', 'Registry outage')

    mockFetchTargets.mockResolvedValue([target])
    mockFetchSnapshot
      .mockResolvedValueOnce(makeSnapshot(target, runningScan))
      .mockResolvedValueOnce(makeSnapshot(target, failedScan))

    render(<ProjectDependenciesTab projectId={1} />)
    await flushMicrotasks()

    expect(mockFetchSnapshot).toHaveBeenCalledTimes(1)

    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    await flushMicrotasks()

    expect(mockFetchSnapshot).toHaveBeenCalledTimes(2)
    expect(mockToastError).toHaveBeenCalledWith('Registry outage')
    expect(mockInvalidate).toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(4000)
    })
    await flushMicrotasks()
    expect(mockFetchSnapshot).toHaveBeenCalledTimes(2)
  })

  it('stops polling on unmount', async () => {
    const target = makeTarget(10, 'Frontend')
    const runningScan = makeScan(6, 10, 'running')

    mockFetchTargets.mockResolvedValue([target])
    mockFetchSnapshot.mockResolvedValue(makeSnapshot(target, runningScan))

    const { unmount } = render(<ProjectDependenciesTab projectId={1} />)
    await flushMicrotasks()

    expect(mockFetchSnapshot).toHaveBeenCalledTimes(1)
    unmount()

    await act(async () => {
      vi.advanceTimersByTime(10000)
    })
    await flushMicrotasks()
    expect(mockFetchSnapshot).toHaveBeenCalledTimes(1)
  })
})
