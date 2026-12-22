import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { db } from '../../db.js'
import { createProject, updateProject } from '../projects/index.js'
import { listScheduledTargets } from './dependency-targets.store.js'
import { createTarget } from './dependency-targets.write.js'
import {
  completeScanFailure,
  completeScanSuccess,
  createRunningScan,
  MAX_SCAN_HISTORY_PER_TARGET,
} from './dependency-scans.store.js'
import { runDependencyScan } from './scanner.service.js'
import {
  executeDependencySchedulerTick,
  resetDependencySchedulerState,
} from './dependency-scheduler.service.js'
import type { DependencyScanRecord } from './dependencies.schemas.js'

const DAY_MS = 24 * 60 * 60 * 1000
const WEEK_MS = 7 * DAY_MS

describe('Dependency Scheduler Tick (real SQLite seam)', () => {
  let allowedRoot: string

  beforeAll(() => {
    allowedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-dep-sched-'))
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
    schedule: 'daily' | 'weekly' | 'manual',
    lastScanAt: string | null,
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
    if (lastScanAt !== null) {
      db.prepare('UPDATE dependency_targets SET last_scan_at = ? WHERE id = ?').run(
        lastScanAt,
        target.id,
      )
    }
    return target
  }

  it('selects due daily (>=24h or never) and weekly (>=7d or never) targets and skips manual or not-yet-due targets', async () => {
    const project = createProject({ name: 'Scheduler App', key: 'SCHED' })
    const now = new Date('2026-12-21T12:00:00.000Z')

    const dailyNever = await makeTarget(project.id, 'Daily Never', 'daily', null)
    const dailyDue = await makeTarget(
      project.id,
      'Daily Due',
      'daily',
      new Date(now.getTime() - DAY_MS).toISOString(),
    )
    const dailyRecent = await makeTarget(
      project.id,
      'Daily Recent',
      'daily',
      new Date(now.getTime() - (DAY_MS - 60_000)).toISOString(),
    )
    const weeklyNever = await makeTarget(project.id, 'Weekly Never', 'weekly', null)
    const weeklyDue = await makeTarget(
      project.id,
      'Weekly Due',
      'weekly',
      new Date(now.getTime() - WEEK_MS).toISOString(),
    )
    const weeklyRecent = await makeTarget(
      project.id,
      'Weekly Recent',
      'weekly',
      new Date(now.getTime() - (WEEK_MS - 60_000)).toISOString(),
    )
    const manualNever = await makeTarget(project.id, 'Manual Never', 'manual', null)

    const scanRunner = vi.fn(async (targetId: number) => makeFakeScan(targetId))

    const result = await executeDependencySchedulerTick({ now, scanRunner })

    expect(result.skipped).toBe(false)
    expect(result.scannedTargetIds.sort((a, b) => a - b)).toEqual(
      [dailyNever.id, dailyDue.id, weeklyNever.id, weeklyDue.id].sort((a, b) => a - b),
    )
    expect(scanRunner).toHaveBeenCalledTimes(4)
    for (const targetId of [dailyNever.id, dailyDue.id, weeklyNever.id, weeklyDue.id]) {
      expect(scanRunner).toHaveBeenCalledWith(targetId, 'scheduled')
    }
    expect(scanRunner).not.toHaveBeenCalledWith(dailyRecent.id, expect.anything())
    expect(scanRunner).not.toHaveBeenCalledWith(weeklyRecent.id, expect.anything())
    expect(scanRunner).not.toHaveBeenCalledWith(manualNever.id, expect.anything())
  })

  it('skips targets belonging to archived projects and resumes automatically when restored', async () => {
    const activeProject = createProject({ name: 'Active', key: 'ACT' })
    const archivedProject = createProject({ name: 'Archived', key: 'ARC' })
    const now = new Date('2026-12-21T12:00:00.000Z')

    const activeTarget = await makeTarget(activeProject.id, 'Active Target', 'daily', null)
    const archivedTarget = await makeTarget(archivedProject.id, 'Archived Target', 'daily', null)

    updateProject(archivedProject.id, { archived: true })

    const scanRunner = vi.fn(async (targetId: number) => makeFakeScan(targetId))
    const firstTick = await executeDependencySchedulerTick({ now, scanRunner })
    expect(firstTick.scannedTargetIds).toEqual([activeTarget.id])
    expect(scanRunner).not.toHaveBeenCalledWith(archivedTarget.id, expect.anything())

    // Restore archived project
    updateProject(archivedProject.id, { archived: false })
    scanRunner.mockClear()

    const secondTick = await executeDependencySchedulerTick({ now, scanRunner })
    expect(secondTick.scannedTargetIds).toEqual(
      expect.arrayContaining([activeTarget.id, archivedTarget.id]),
    )
    expect(scanRunner).toHaveBeenCalledWith(archivedTarget.id, 'scheduled')
  })

  it('skips overlapping scheduler ticks while a previous tick is still in flight', async () => {
    const project = createProject({ name: 'Overlap App', key: 'OVL' })
    const target = await makeTarget(project.id, 'Slow Target', 'daily', null)

    let releaseScan!: () => void
    const scanStarted = new Promise<void>((resolve) => {
      releaseScan = resolve
    })
    let finishScan!: () => void
    const scanGate = new Promise<void>((resolve) => {
      finishScan = resolve
    })

    const scanRunner = vi.fn(async (targetId: number) => {
      releaseScan()
      await scanGate
      return makeFakeScan(targetId)
    })

    const firstTickPromise = executeDependencySchedulerTick({
      now: new Date('2026-12-21T12:00:00.000Z'),
      scanRunner,
    })

    await scanStarted
    const overlappingTick = await executeDependencySchedulerTick({
      now: new Date('2026-12-21T12:01:00.000Z'),
      scanRunner,
    })

    expect(overlappingTick).toEqual({ skipped: true, scannedTargetIds: [] })
    expect(scanRunner).toHaveBeenCalledTimes(1)

    finishScan()
    const firstTickResult = await firstTickPromise
    expect(firstTickResult).toEqual({ skipped: false, scannedTargetIds: [target.id] })
  })

  it('prevents concurrent scan on the same target when a manual scan is already in flight', async () => {
    const project = createProject({ name: 'Concurrent App', key: 'CON' })
    const repoDir = path.join(allowedRoot, 'concurrent-repo')
    fs.mkdirSync(repoDir, { recursive: true })
    fs.writeFileSync(
      path.join(repoDir, 'package.json'),
      JSON.stringify({ name: 'concurrent-app', dependencies: { express: '4.18.2' } }),
    )

    const target = await createTarget(
      project.id,
      {
        name: 'Concurrent Target',
        source_type: 'local',
        ecosystem: 'node',
        local_path: repoDir,
        schedule: 'daily',
      },
      { allowedRoots: [allowedRoot] },
    )
    const otherTarget = await makeTarget(project.id, 'Other Target', 'daily', null)

    let markFetchEntered!: () => void
    const fetchEntered = new Promise<void>((resolve) => {
      markFetchEntered = resolve
    })
    let releaseFetch!: () => void
    const fetchGate = new Promise<void>((resolve) => {
      releaseFetch = resolve
    })

    const manualFetch = vi.fn(async (url: string | URL | Request) => {
      markFetchEntered()
      await fetchGate
      const u = url instanceof Request ? url.url : url.toString()
      if (u.includes('registry.npmjs.org')) {
        return new Response(JSON.stringify({ 'dist-tags': { latest: '4.18.2' } }), { status: 200 })
      }
      return new Response(JSON.stringify({ results: [{}] }), { status: 200 })
    })

    const manualPromise = runDependencyScan(target.id, 'manual', {
      allowedRoots: [allowedRoot],
      fetchImpl: manualFetch as typeof fetch,
    })

    await fetchEntered

    const scheduledResult = await executeDependencySchedulerTick({
      now: new Date('2026-12-21T12:00:00.000Z'),
      scanRunner: (id, triggerType) =>
        runDependencyScan(id, triggerType, {
          allowedRoots: [allowedRoot],
          fetchImpl: async () => new Response(JSON.stringify({ results: [] }), { status: 200 }),
        }),
    })

    // The target with an in-flight manual scan should not have started a concurrent scheduled scan,
    // while the other due target should still proceed.
    expect(scheduledResult.skipped).toBe(false)
    expect(scheduledResult.scannedTargetIds).not.toContain(target.id)
    expect(scheduledResult.scannedTargetIds).toContain(otherTarget.id)

    releaseFetch()
    const manualScan = await manualPromise
    expect(manualScan.status).toBe('success')
    expect(manualScan.trigger_type).toBe('manual')
  })

  it('skips a target with a pre-existing running scan row in SQLite without aborting other due targets', async () => {
    const project = createProject({ name: 'Cross-Process App', key: 'XPC' })
    const busyTarget = await makeTarget(project.id, 'Busy Target', 'daily', null)
    const freeRepoDir = path.join(allowedRoot, 'free-target-repo')
    fs.mkdirSync(freeRepoDir, { recursive: true })
    fs.writeFileSync(
      path.join(freeRepoDir, 'package.json'),
      JSON.stringify({ name: 'free-app', dependencies: { express: '4.18.2' } }),
    )
    const freeTarget = await createTarget(
      project.id,
      {
        name: 'Free Target',
        source_type: 'local',
        ecosystem: 'node',
        local_path: freeRepoDir,
        schedule: 'daily',
      },
      { allowedRoots: [allowedRoot] },
    )

    // Simulate an in-flight scan started by the separate API process
    const preExisting = createRunningScan(busyTarget.id, 'manual')
    expect(() => createRunningScan(busyTarget.id, 'scheduled')).toThrow(
      'A scan is already running for this target',
    )

    const result = await executeDependencySchedulerTick({
      now: new Date('2026-12-21T12:00:00.000Z'),
      scanRunner: (id, triggerType) =>
        runDependencyScan(id, triggerType, {
          allowedRoots: [allowedRoot],
          fetchImpl: async (url: string | URL | Request) => {
            const u = url instanceof Request ? url.url : url.toString()
            if (u.includes('registry.npmjs.org')) {
              return new Response(JSON.stringify({ 'dist-tags': { latest: '4.18.2' } }), {
                status: 200,
              })
            }
            return new Response(JSON.stringify({ results: [{}] }), { status: 200 })
          },
        }),
    })

    expect(result.skipped).toBe(false)
    expect(result.scannedTargetIds).toEqual([freeTarget.id])

    const busyRow = db
      .prepare('SELECT id, status FROM dependency_scans WHERE id = ?')
      .get(preExisting.id) as { id: number; status: string }
    expect(busyRow.status).toBe('running')
  })

  it('prunes scan history to retain only the most recent 30 scans per target on completion', async () => {
    const project = createProject({ name: 'Prune App', key: 'PRN' })
    const target = await makeTarget(project.id, 'Pruned Target', 'daily', null)

    const createdIds: number[] = []
    for (let i = 1; i <= 35; i++) {
      const running = createRunningScan(target.id, i % 2 === 0 ? 'scheduled' : 'manual')
      createdIds.push(running.id)
      if (i % 5 === 0) {
        completeScanFailure(target.id, running.id, `Failure #${i}`)
      } else {
        completeScanSuccess(
          target.id,
          running.id,
          {
            lockfile_type: null,
            total_packages: i,
            direct_packages: 1,
            outdated_major: 0,
            outdated_minor: 0,
            outdated_patch: 0,
            vuln_critical: 0,
            vuln_high: 0,
            vuln_medium: 0,
            vuln_low: 0,
            vuln_unknown: 0,
          },
          [],
          [],
        )
      }
    }

    const rows = db
      .prepare('SELECT id FROM dependency_scans WHERE target_id = ? ORDER BY id DESC')
      .all(target.id) as { id: number }[]

    expect(rows).toHaveLength(MAX_SCAN_HISTORY_PER_TARGET)
    expect(rows.map((r) => r.id)).toEqual(createdIds.slice(-MAX_SCAN_HISTORY_PER_TARGET).reverse())
  })

  it('listScheduledTargets excludes manual targets and honors optional projectIds filter', async () => {
    const projectA = createProject({ name: 'Sched A', key: 'SA' })
    const projectB = createProject({ name: 'Sched B', key: 'SB' })
    const repoA = path.join(allowedRoot, 'sched-a')
    const repoB = path.join(allowedRoot, 'sched-b')
    fs.mkdirSync(repoA, { recursive: true })
    fs.mkdirSync(repoB, { recursive: true })

    await createTarget(
      projectA.id,
      {
        name: 'Manual A',
        source_type: 'local',
        ecosystem: 'node',
        local_path: repoA,
        schedule: 'manual',
      },
      { allowedRoots: [allowedRoot] },
    )
    const dailyA = await createTarget(
      projectA.id,
      {
        name: 'Daily A',
        source_type: 'local',
        ecosystem: 'node',
        local_path: repoA,
        schedule: 'daily',
      },
      { allowedRoots: [allowedRoot] },
    )
    const weeklyB = await createTarget(
      projectB.id,
      {
        name: 'Weekly B',
        source_type: 'local',
        ecosystem: 'node',
        local_path: repoB,
        schedule: 'weekly',
      },
      { allowedRoots: [allowedRoot] },
    )

    expect(listScheduledTargets().map((t) => t.id)).toEqual([dailyA.id, weeklyB.id])
    expect(listScheduledTargets([projectA.id]).map((t) => t.id)).toEqual([dailyA.id])
    expect(listScheduledTargets([])).toEqual([])
  })
})
