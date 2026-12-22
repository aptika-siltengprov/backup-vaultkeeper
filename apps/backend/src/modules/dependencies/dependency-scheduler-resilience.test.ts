import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { db } from '../../db.js'
import { createProject, updateProject } from '../projects/index.js'
import { createTarget } from './dependency-targets.write.js'
import { createRunningScan, STALE_SCAN_TIMEOUT_MS } from './dependency-scans.store.js'
import { reconcileStaleDependencyScans } from './scanner.service.js'
import {
  abortActiveDependencyScans,
  startDependencyScan,
  runDependencyScan,
} from './scanner.service.js'
import {
  executeDependencySchedulerTick,
  resetDependencySchedulerState,
} from './dependency-scheduler.service.js'
import type { DependencyScanRecord } from './dependencies.schemas.js'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const WEEK_MS = 7 * DAY_MS

describe('Dependency scheduler resilience, reconciliation, and shutdown cancellation', () => {
  let allowedRoot: string

  beforeAll(() => {
    allowedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-dep-resil-'))
  })

  afterAll(() => {
    fs.rmSync(allowedRoot, { recursive: true, force: true })
  })

  beforeEach(() => {
    resetDependencySchedulerState()
    db.prepare('DELETE FROM dependency_vulnerabilities').run()
    db.prepare('DELETE FROM dependency_packages').run()
    db.prepare('DELETE FROM dependency_scans').run()
    db.prepare('DELETE FROM dependency_targets').run()
    db.prepare('DELETE FROM project_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM projects').run()
  })

  function makeFakeScan(targetId: number): DependencyScanRecord {
    return {
      id: 1,
      target_id: targetId,
      status: 'success',
      trigger_type: 'scheduled',
      commit_sha: null,
      lockfile_type: null,
      total_packages: 0,
      direct_packages: 0,
      outdated_major: 0,
      outdated_minor: 0,
      outdated_patch: 0,
      vuln_critical: 0,
      vuln_high: 0,
      vuln_medium: 0,
      vuln_low: 0,
      vuln_unknown: 0,
      error_message: null,
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
    }
  }

  async function makeTarget(
    projectId: number,
    name: string,
    schedule: 'daily' | 'weekly',
    lastScanAt: string | null,
    lastScanStatus: 'success' | 'failed' | 'running' | null = null,
  ) {
    const target = await createTarget(
      projectId,
      {
        name,
        source_type: 'local',
        ecosystem: 'node',
        local_path: path.join(allowedRoot, name.toLowerCase().replaceAll(/\s+/g, '-')),
        schedule,
      },
      { allowedRoots: [allowedRoot] },
    )
    if (lastScanAt !== null || lastScanStatus !== null) {
      db.prepare(
        'UPDATE dependency_targets SET last_scan_at = ?, last_scan_status = ? WHERE id = ?',
      ).run(lastScanAt, lastScanStatus, target.id)
    }
    return target
  }

  it('retries failed daily and weekly scheduled scans after 6 hours while keeping 24h/7d cadence after success', async () => {
    const project = createProject({ name: 'Backoff App', key: 'BKOF' })
    const now = new Date('2026-12-22T12:00:00.000Z')

    const failedDailyTooSoon = await makeTarget(
      project.id,
      'Failed Daily Soon',
      'daily',
      new Date(now.getTime() - (6 * HOUR_MS - 60_000)).toISOString(),
      'failed',
    )
    const failedDailyDue = await makeTarget(
      project.id,
      'Failed Daily Due',
      'daily',
      new Date(now.getTime() - 6 * HOUR_MS).toISOString(),
      'failed',
    )
    const failedWeeklyTooSoon = await makeTarget(
      project.id,
      'Failed Weekly Soon',
      'weekly',
      new Date(now.getTime() - (6 * HOUR_MS - 60_000)).toISOString(),
      'failed',
    )
    const failedWeeklyDue = await makeTarget(
      project.id,
      'Failed Weekly Due',
      'weekly',
      new Date(now.getTime() - 6 * HOUR_MS).toISOString(),
      'failed',
    )
    const successDailyWait = await makeTarget(
      project.id,
      'Success Daily Wait',
      'daily',
      new Date(now.getTime() - 12 * HOUR_MS).toISOString(),
      'success',
    )
    const successWeeklyWait = await makeTarget(
      project.id,
      'Success Weekly Wait',
      'weekly',
      new Date(now.getTime() - 2 * DAY_MS).toISOString(),
      'success',
    )
    const successDailyDue = await makeTarget(
      project.id,
      'Success Daily Due',
      'daily',
      new Date(now.getTime() - DAY_MS).toISOString(),
      'success',
    )
    const successWeeklyDue = await makeTarget(
      project.id,
      'Success Weekly Due',
      'weekly',
      new Date(now.getTime() - WEEK_MS).toISOString(),
      'success',
    )

    const scanRunner = vi.fn(async (targetId: number) => makeFakeScan(targetId))
    const result = await executeDependencySchedulerTick({ now, scanRunner })

    const expected = [
      failedDailyDue.id,
      failedWeeklyDue.id,
      successDailyDue.id,
      successWeeklyDue.id,
    ].sort((a, b) => a - b)
    expect(result.scannedTargetIds.sort((a, b) => a - b)).toEqual(expected)
    expect(scanRunner).not.toHaveBeenCalledWith(failedDailyTooSoon.id, expect.anything())
    expect(scanRunner).not.toHaveBeenCalledWith(failedWeeklyTooSoon.id, expect.anything())
    expect(scanRunner).not.toHaveBeenCalledWith(successDailyWait.id, expect.anything())
    expect(scanRunner).not.toHaveBeenCalledWith(successWeeklyWait.id, expect.anything())
  })

  it('re-checks parent project archive state right before executing scheduled scans', async () => {
    const p1 = createProject({ name: 'Project One', key: 'PONE' })
    const p2 = createProject({ name: 'Project Two', key: 'PTWO' })
    const now = new Date('2026-12-22T12:00:00.000Z')

    const t1 = await makeTarget(p1.id, 'Target One', 'daily', null)
    const t2 = await makeTarget(p2.id, 'Target Two', 'daily', null)

    const scanRunner = vi.fn(async (targetId: number) => {
      if (targetId === t1.id) {
        // Archive project 2 mid-tick after dueTargets was queried
        updateProject(p2.id, { archived: true })
      }
      return makeFakeScan(targetId)
    })

    const result = await executeDependencySchedulerTick({ now, scanRunner })
    expect(result.scannedTargetIds).toEqual([t1.id])
    expect(scanRunner).not.toHaveBeenCalledWith(t2.id, expect.anything())

    // Direct scheduled scan invocation must also reject archived projects
    expect(() => startDependencyScan(t2.id, 'scheduled')).toThrow(/archived/i)
  })

  it('aborts in-flight scans via AbortSignal on shutdown so git terminates and temp dirs clean up', async () => {
    const project = createProject({ name: 'Shutdown App', key: 'SHUT' })
    const target = await createTarget(
      project.id,
      {
        name: 'Git Target',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/example/repo.git',
        schedule: 'manual',
      },
      { allowedRoots: [allowedRoot], validateRepoUrlNotSSRF: async () => undefined },
    )

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-dep-git-abort-'))
    const cleanup = vi.fn(() => {
      fs.rmSync(tempDir, { recursive: true, force: true })
    })
    let receivedSignal: AbortSignal | undefined
    let markStarted!: () => void
    const started = new Promise<void>((resolve) => {
      markStarted = resolve
    })

    const scanPromise = runDependencyScan(target.id, 'manual', {
      ssrfEnabled: false,
      gitFetcher: async (req) => {
        receivedSignal = req.signal
        markStarted()
        return new Promise((_resolve, reject) => {
          const onAbort = () => {
            cleanup()
            reject(new Error('Scan aborted due to shutdown'))
          }
          if (req.signal?.aborted) {
            onAbort()
            return
          }
          req.signal?.addEventListener('abort', onAbort, { once: true })
        })
      },
    })

    await started
    expect(receivedSignal).toBeDefined()
    expect(receivedSignal?.aborted).toBe(false)

    abortActiveDependencyScans()
    const scan = await scanPromise

    expect(receivedSignal?.aborted).toBe(true)
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(fs.existsSync(tempDir)).toBe(false)
    expect(scan.status).toBe('failed')
    expect(scan.error_message).toMatch(/abort/i)
  })

  it('reconciles orphaned stale running scans and removes stale temp git directories while preserving fresh ones', async () => {
    const project = createProject({ name: 'Reconcile App', key: 'RCNL' })
    const staleTarget = await makeTarget(project.id, 'Stale Scan Target', 'daily', null)
    const freshTarget = await makeTarget(project.id, 'Fresh Scan Target', 'daily', null)

    const staleScan = createRunningScan(staleTarget.id, 'manual')
    const freshScan = createRunningScan(freshTarget.id, 'manual')

    const nowMs = Date.now()
    const staleStartedAt = new Date(nowMs - STALE_SCAN_TIMEOUT_MS - 60_000).toISOString()
    db.prepare('UPDATE dependency_scans SET started_at = ? WHERE id = ?').run(
      staleStartedAt,
      staleScan.id,
    )

    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-reconcile-root-'))
    const staleGitDir = path.join(tempRoot, 'meeatwork-dep-git-stale-1')
    const freshGitDir = path.join(tempRoot, 'meeatwork-dep-git-fresh-1')
    const unrelatedDir = path.join(tempRoot, 'other-temp-dir')
    fs.mkdirSync(staleGitDir)
    fs.mkdirSync(freshGitDir)
    fs.mkdirSync(unrelatedDir)

    const oldTimeSec = (nowMs - STALE_SCAN_TIMEOUT_MS - 60_000) / 1000
    fs.utimesSync(staleGitDir, oldTimeSec, oldTimeSec)
    fs.utimesSync(unrelatedDir, oldTimeSec, oldTimeSec)

    try {
      const summary = reconcileStaleDependencyScans({
        nowMs,
        tempDir: tempRoot,
      })

      expect(summary.failedScans).toBe(1)
      expect(summary.removedTempDirs).toBe(1)

      const staleRow = db
        .prepare('SELECT status, error_message, finished_at FROM dependency_scans WHERE id = ?')
        .get(staleScan.id) as {
        status: string
        error_message: string | null
        finished_at: string | null
      }
      expect(staleRow.status).toBe('failed')
      expect(staleRow.error_message).toMatch(/timed out|exited/i)
      expect(staleRow.finished_at).not.toBeNull()

      const freshRow = db
        .prepare('SELECT status FROM dependency_scans WHERE id = ?')
        .get(freshScan.id) as { status: string }
      expect(freshRow.status).toBe('running')

      expect(fs.existsSync(staleGitDir)).toBe(false)
      expect(fs.existsSync(freshGitDir)).toBe(true)
      expect(fs.existsSync(unrelatedDir)).toBe(true)
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true })
    }
  })
})
