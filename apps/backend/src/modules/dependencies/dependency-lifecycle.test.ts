import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Express } from 'express'
import { db } from '../../db.js'
import { buildApp } from '../../test-utils/build-app.js'
import { createProject } from '../projects/index.js'
import { getTargetSnapshot } from './dependency-targets.store.js'
import { createTarget } from './dependency-targets.write.js'
import {
  completeScanFailure,
  completeScanSuccess,
  createRunningScan,
  MAX_SCAN_HISTORY_PER_TARGET,
} from './dependency-scans.store.js'
import { runDependencyScan } from './scanner.service.js'

const EMPTY_COUNTS = {
  lockfile_type: null,
  total_packages: 1,
  direct_packages: 1,
  outdated_major: 0,
  outdated_minor: 0,
  outdated_patch: 0,
  vuln_critical: 1,
  vuln_high: 0,
  vuln_medium: 0,
  vuln_low: 0,
  vuln_unknown: 0,
}

describe('Dependency scan lifecycle (store, scanner, target routes)', () => {
  let app: Express
  let sessionCookie: string
  let allowedRoot: string

  beforeAll(async () => {
    allowedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-dep-lifecycle-'))
    process.env.DEPENDENCY_LOCAL_ROOTS = allowedRoot
    app = await buildApp('full')

    const email = `deps-lifecycle-${Date.now()}@mail.local`
    const { createUser } = await import('../../platform/index.js')
    await createUser({ email, password: 'password123', name: 'Lifecycle User' })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email, password: 'password123' })
    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  afterAll(() => {
    delete process.env.DEPENDENCY_LOCAL_ROOTS
    fs.rmSync(allowedRoot, { recursive: true, force: true })
  })

  beforeEach(() => {
    db.prepare('DELETE FROM dependency_vulnerabilities').run()
    db.prepare('DELETE FROM dependency_packages').run()
    db.prepare('DELETE FROM dependency_scans').run()
    db.prepare('DELETE FROM dependency_targets').run()
    db.prepare('DELETE FROM project_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM projects').run()
  })

  function createLocalRepo(name: string): string {
    const dir = path.join(allowedRoot, name)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({ name, version: '1.0.0', dependencies: { express: '4.18.2' } }),
    )
    return dir
  }

  async function makeLocalTarget(projectId: number, name: string, dir: string) {
    return await createTarget(
      projectId,
      {
        name,
        source_type: 'local',
        ecosystem: 'node',
        local_path: dir,
        schedule: 'manual',
      },
      { allowedRoots: [allowedRoot] },
    )
  }

  it('retains the latest success scan across 30 consecutive failures during pruning', async () => {
    const project = createProject({ name: 'Prune Retain', key: 'PRET' })
    const target = await makeLocalTarget(
      project.id,
      'Retained Target',
      createLocalRepo('prune-retain'),
    )

    const initial = createRunningScan(target.id, 'manual')
    const savedSuccess = completeScanSuccess(
      target.id,
      initial.id,
      EMPTY_COUNTS,
      [
        {
          name: 'express',
          current_version: '4.18.2',
          latest_version: '4.18.2',
          update_type: 'none',
          is_direct: true,
          is_dev: false,
          ecosystem: 'node',
        },
      ],
      [
        {
          package_name: 'express',
          installed_version: '4.18.2',
          advisory_id: 'GHSA-test-1',
          aliases: [],
          severity: 'critical',
          fixed_version: '4.19.0',
          summary: 'Test vuln',
          reference_url: null,
        },
      ],
    )
    expect(savedSuccess?.status).toBe('success')

    for (let i = 1; i <= MAX_SCAN_HISTORY_PER_TARGET + 5; i++) {
      const running = createRunningScan(target.id, 'scheduled')
      completeScanFailure(target.id, running.id, `Failure ${i}`)
    }

    const retainedSuccess = db
      .prepare('SELECT id, status, vuln_critical FROM dependency_scans WHERE id = ?')
      .get(initial.id) as { id: number; status: string; vuln_critical: number } | undefined

    expect(retainedSuccess).toEqual({
      id: initial.id,
      status: 'success',
      vuln_critical: 1,
    })

    const totalRows = db
      .prepare('SELECT COUNT(*) AS count FROM dependency_scans WHERE target_id = ?')
      .get(target.id) as { count: number }
    expect(totalRows.count).toBe(MAX_SCAN_HISTORY_PER_TARGET + 1)

    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.latest_scan?.status).toBe('failed')
    expect(snapshot.target.latest_scan?.status).toBe('failed')
    expect(snapshot.target.latest_success_scan?.status).toBe('success')
    expect(snapshot.target.latest_success_scan?.vuln_critical).toBe(1)
  })

  it('enforces at most one running scan per target via a partial unique index in SQLite', async () => {
    const project = createProject({ name: 'Unique Index', key: 'UNIQ' })
    const target = await makeLocalTarget(project.id, 'Unique Target', createLocalRepo('unique-idx'))

    createRunningScan(target.id, 'manual')

    expect(() => {
      db.prepare(
        `INSERT INTO dependency_scans (target_id, status, trigger_type, started_at)
         VALUES (?, 'running', 'scheduled', ?)`,
      ).run(target.id, new Date().toISOString())
    }).toThrow(/UNIQUE constraint failed/)
  })

  it('guards scan completion on status = running so late completion after stale timeout cannot overwrite a newer scan', async () => {
    const project = createProject({ name: 'Stale Guard', key: 'STLG' })
    const target = await makeLocalTarget(project.id, 'Stale Target', createLocalRepo('stale-guard'))

    const oldScan = createRunningScan(target.id, 'manual')
    const staleStartedAt = new Date(Date.now() - 20 * 60 * 1000).toISOString()
    db.prepare('UPDATE dependency_scans SET started_at = ? WHERE id = ?').run(
      staleStartedAt,
      oldScan.id,
    )

    // New scan marks the stale one as failed and becomes the active running scan
    const newScan = createRunningScan(target.id, 'scheduled')
    const completedNew = completeScanSuccess(
      target.id,
      newScan.id,
      {
        ...EMPTY_COUNTS,
        total_packages: 5,
        vuln_critical: 0,
      },
      [
        {
          name: 'zod',
          current_version: '4.0.0',
          latest_version: '4.0.0',
          update_type: 'none',
          is_direct: true,
          is_dev: false,
          ecosystem: 'node',
        },
      ],
      [],
    )
    expect(completedNew?.status).toBe('success')

    // Late completion of oldScan (both success and failure) must NOT overwrite snapshot or target status
    completeScanSuccess(
      target.id,
      oldScan.id,
      {
        ...EMPTY_COUNTS,
        total_packages: 99,
        vuln_critical: 9,
      },
      [
        {
          name: 'stale-pkg',
          current_version: '0.0.1',
          latest_version: '1.0.0',
          update_type: 'major',
          is_direct: true,
          is_dev: false,
          ecosystem: 'node',
        },
      ],
      [
        {
          package_name: 'stale-pkg',
          installed_version: '0.0.1',
          advisory_id: 'GHSA-stale-1',
          aliases: [],
          severity: 'critical',
          fixed_version: '1.0.0',
          summary: 'Stale vuln',
          reference_url: null,
        },
      ],
    )
    completeScanFailure(target.id, oldScan.id, 'Late failure')

    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.target.last_scan_status).toBe('success')
    expect(snapshot.latest_scan?.id).toBe(newScan.id)
    expect(snapshot.latest_scan?.total_packages).toBe(5)
    expect(snapshot.packages.map((p) => p.name)).toEqual(['zod'])
    expect(snapshot.vulnerabilities).toHaveLength(0)

    const oldRow = db
      .prepare('SELECT status, total_packages FROM dependency_scans WHERE id = ?')
      .get(oldScan.id) as { status: string; total_packages: number }
    expect(oldRow.status).toBe('failed')
    expect(oldRow.total_packages).toBe(0)
  })

  it('aborts persistence cleanly when a target is deleted mid-scan without FK errors', async () => {
    const project = createProject({ name: 'Mid-Delete', key: 'MDEL' })
    const repoDir = createLocalRepo('mid-delete')
    const target = await makeLocalTarget(project.id, 'Deleted Target', repoDir)

    let releaseFetch!: () => void
    const fetchGate = new Promise<void>((resolve) => {
      releaseFetch = resolve
    })
    let markEntered!: () => void
    const entered = new Promise<void>((resolve) => {
      markEntered = resolve
    })

    const scanPromise = runDependencyScan(target.id, 'manual', {
      allowedRoots: [allowedRoot],
      fetchImpl: async (url) => {
        markEntered()
        await fetchGate
        const u = url instanceof Request ? url.url : url.toString()
        if (u.includes('registry.npmjs.org')) {
          return new Response(JSON.stringify({ 'dist-tags': { latest: '4.19.0' } }), {
            status: 200,
          })
        }
        return new Response(JSON.stringify({ results: [{}] }), { status: 200 })
      },
    })

    await entered

    const delRes = await request(app)
      .delete(`/api/dependencies/targets/${target.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
    expect(delRes.status).toBe(200)
    expect(delRes.body).toEqual({ message: 'Dependency target deleted successfully' })

    releaseFetch()
    const scanResult = await scanPromise
    expect(scanResult).toBeDefined()
    expect(scanResult.status).toBe('failed')

    const pkgCount = db
      .prepare('SELECT COUNT(*) AS count FROM dependency_packages WHERE target_id = ?')
      .get(target.id) as { count: number }
    expect(pkgCount.count).toBe(0)
  })

  it('returns 409 when editing ecosystem or source config while a scan is running and clears snapshot otherwise', async () => {
    const project = createProject({ name: 'Edit Guard', key: 'EDTG' })
    const repoA = createLocalRepo('edit-a')
    const repoB = createLocalRepo('edit-b')
    const target = await makeLocalTarget(project.id, 'Editable Target', repoA)

    const initial = createRunningScan(target.id, 'manual')
    completeScanSuccess(
      target.id,
      initial.id,
      EMPTY_COUNTS,
      [
        {
          name: 'express',
          current_version: '4.18.2',
          latest_version: '4.19.0',
          update_type: 'minor',
          is_direct: true,
          is_dev: false,
          ecosystem: 'node',
        },
      ],
      [
        {
          package_name: 'express',
          installed_version: '4.18.2',
          advisory_id: 'GHSA-edit-1',
          aliases: [],
          severity: 'high',
          fixed_version: '4.19.0',
          summary: 'Old vuln',
          reference_url: null,
        },
      ],
    )

    // While a scan is running, editing source/ecosystem returns 409
    const inFlight = createRunningScan(target.id, 'manual')
    const conflictRes = await request(app)
      .put(`/api/dependencies/targets/${target.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ ecosystem: 'go' })
    expect(conflictRes.status).toBe(409)

    const sourceConflictRes = await request(app)
      .put(`/api/dependencies/targets/${target.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ local_path: repoB })
    expect(sourceConflictRes.status).toBe(409)

    // Non-source metadata edit (name / schedule) is still allowed while running
    const renameRes = await request(app)
      .put(`/api/dependencies/targets/${target.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Renamed Target', schedule: 'daily' })
    expect(renameRes.status).toBe(200)
    expect(renameRes.body.name).toBe('Renamed Target')

    completeScanFailure(target.id, inFlight.id, 'Done')

    // Once no scan is running, changing source config clears snapshot and resets last_scan_at/status
    const editRes = await request(app)
      .put(`/api/dependencies/targets/${target.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ local_path: repoB })
    expect(editRes.status).toBe(200)
    expect(editRes.body.last_scan_at).toBeNull()
    expect(editRes.body.last_scan_status).toBeNull()

    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages).toHaveLength(0)
    expect(snapshot.vulnerabilities).toHaveLength(0)
    expect(snapshot.target.last_scan_at).toBeNull()
    expect(snapshot.target.last_scan_status).toBeNull()
  })

  it('preserves matching target and snapshot latest_success_scan when older than scan history limit', async () => {
    const project = createProject({ name: 'Older Success Fallback', key: 'OSFB' })
    const repo = createLocalRepo('older-success-fallback')
    const target = await makeLocalTarget(project.id, 'Older Success Fallback', repo)

    const firstSuccess = createRunningScan(target.id, 'manual')
    completeScanSuccess(
      target.id,
      firstSuccess.id,
      { ...EMPTY_COUNTS, lockfile_type: 'pnpm-lock.yaml', total_packages: 5, direct_packages: 2 },
      [],
      [],
    )

    let latestFailedId = firstSuccess.id
    for (let i = 0; i < MAX_SCAN_HISTORY_PER_TARGET; i += 1) {
      const failed = createRunningScan(target.id, 'scheduled')
      completeScanFailure(target.id, failed.id, `Failure #${i}`)
      latestFailedId = failed.id
    }

    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.scans).toHaveLength(MAX_SCAN_HISTORY_PER_TARGET)
    expect(snapshot.scans.some((scan) => scan.id === firstSuccess.id)).toBe(false)
    expect(snapshot.latest_scan?.id).toBe(latestFailedId)
    expect(snapshot.target.latest_scan?.id).toBe(latestFailedId)
    expect(snapshot.latest_success_scan?.id).toBe(firstSuccess.id)
    expect(snapshot.target.latest_success_scan?.id).toBe(firstSuccess.id)
  })
})
