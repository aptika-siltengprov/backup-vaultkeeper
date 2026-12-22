import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../test-utils/build-app.js'
import { db } from '../../db.js'

function seedTarget(
  projectId: number,
  name: string,
  ecosystem: 'node' | 'go' | 'php' = 'node',
): number {
  const now = new Date().toISOString()
  const info = db
    .prepare(
      `INSERT INTO dependency_targets (
         project_id, name, source_type, ecosystem, repo_url, schedule, created_at, updated_at
       ) VALUES (?, ?, 'git', ?, ?, 'daily', ?, ?)`,
    )
    .run(
      projectId,
      name,
      ecosystem,
      `https://github.com/org/${name.toLowerCase().replace(/\s+/g, '-')}.git`,
      now,
      now,
    )
  return Number(info.lastInsertRowid)
}

function seedScan(params: {
  targetId: number
  status: 'running' | 'success' | 'failed'
  startedAt: string
  finishedAt?: string | null
  outdatedMajor?: number
  vulnCritical?: number
  vulnHigh?: number
  errorMessage?: string | null
}): number {
  const finishedAt =
    params.finishedAt !== undefined
      ? params.finishedAt
      : params.status === 'running'
        ? null
        : params.startedAt

  const info = db
    .prepare(
      `INSERT INTO dependency_scans (
         target_id, status, trigger_type, total_packages, direct_packages,
         outdated_major, outdated_minor, outdated_patch,
         vuln_critical, vuln_high, vuln_medium, vuln_low, vuln_unknown,
         error_message, started_at, finished_at
       ) VALUES (?, ?, 'manual', 10, 5, ?, 0, 0, ?, ?, 0, 0, 0, ?, ?, ?)`,
    )
    .run(
      params.targetId,
      params.status,
      params.outdatedMajor ?? 0,
      params.vulnCritical ?? 0,
      params.vulnHigh ?? 0,
      params.errorMessage ?? null,
      params.startedAt,
      finishedAt,
    )

  const scanAt = finishedAt ?? params.startedAt
  db.prepare(
    'UPDATE dependency_targets SET last_scan_at = ?, last_scan_status = ? WHERE id = ?',
  ).run(scanAt, params.status, params.targetId)

  return Number(info.lastInsertRowid)
}

describe('Dependency API contracts & Project Hub worst-status aggregation (#7)', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `deps-contracts-${Date.now()}@mail.local`
    const { createUser } = await import('../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Contracts User',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    db.prepare('DELETE FROM dependency_vulnerabilities').run()
    db.prepare('DELETE FROM dependency_packages').run()
    db.prepare('DELETE FROM dependency_scans').run()
    db.prepare('DELETE FROM dependency_targets').run()
    db.prepare('DELETE FROM project_pins').run()
    db.prepare('DELETE FROM projects').run()
  })

  async function createProject(name: string, key: string): Promise<number> {
    const res = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name, key })
    expect(res.status).toBe(201)
    return res.body.id as number
  }

  it('returns latest_scan (any status) and latest_success_scan consistently across target, overview, and snapshot endpoints', async () => {
    const projectId = await createProject('Contract App', 'CTR')
    const targetWithFailure = seedTarget(projectId, 'Frontend', 'node')
    const targetFailedOnly = seedTarget(projectId, 'Worker', 'go')

    const successScanId = seedScan({
      targetId: targetWithFailure,
      status: 'success',
      startedAt: '2026-12-20T10:00:00.000Z',
      outdatedMajor: 2,
      vulnCritical: 1,
      vulnHigh: 3,
    })
    const failedScanId = seedScan({
      targetId: targetWithFailure,
      status: 'failed',
      startedAt: '2026-12-21T10:00:00.000Z',
      errorMessage: 'Registry 503',
    })

    const onlyFailedScanId = seedScan({
      targetId: targetFailedOnly,
      status: 'failed',
      startedAt: '2026-12-21T11:00:00.000Z',
      errorMessage: 'Auth failed',
    })

    // 1. Project targets list
    const listRes = await request(app)
      .get(`/api/dependencies/projects/${projectId}/targets`)
      .set('Cookie', sessionCookie)
    expect(listRes.status).toBe(200)
    const listBody = listRes.body as Array<{
      id: number
      latest_scan: { id: number; status: string } | null
      latest_success_scan: { id: number; status: string } | null
    }>
    const listedFrontend = listBody.find((t) => t.id === targetWithFailure)!
    const listedWorker = listBody.find((t) => t.id === targetFailedOnly)!

    expect(listedFrontend.latest_scan?.id).toBe(failedScanId)
    expect(listedFrontend.latest_scan?.status).toBe('failed')
    expect(listedFrontend.latest_success_scan?.id).toBe(successScanId)
    expect(listedFrontend.latest_success_scan?.status).toBe('success')

    expect(listedWorker.latest_scan?.id).toBe(onlyFailedScanId)
    expect(listedWorker.latest_scan?.status).toBe('failed')
    expect(listedWorker.latest_success_scan).toBeNull()

    // 2. Single target GET
    const getRes = await request(app)
      .get(`/api/dependencies/targets/${targetWithFailure}`)
      .set('Cookie', sessionCookie)
    expect(getRes.status).toBe(200)
    expect(getRes.body.latest_scan.id).toBe(failedScanId)
    expect(getRes.body.latest_success_scan.id).toBe(successScanId)

    // 3. Global overview GET
    const overviewRes = await request(app)
      .get('/api/dependencies/overview')
      .set('Cookie', sessionCookie)
    expect(overviewRes.status).toBe(200)
    const overviewBody = overviewRes.body as {
      targets: Array<{
        id: number
        latest_scan: { id: number } | null
        latest_success_scan: { id: number } | null
        outdated_major: number
        vuln_critical: number
        vuln_high: number
      }>
    }
    const ovFrontend = overviewBody.targets.find((t) => t.id === targetWithFailure)!
    expect(ovFrontend.latest_scan?.id).toBe(failedScanId)
    expect(ovFrontend.latest_success_scan?.id).toBe(successScanId)
    expect(ovFrontend.outdated_major).toBe(2)
    expect(ovFrontend.vuln_critical).toBe(1)
    expect(ovFrontend.vuln_high).toBe(3)

    const ovWorker = overviewBody.targets.find((t) => t.id === targetFailedOnly)!
    expect(ovWorker.latest_scan?.id).toBe(onlyFailedScanId)
    expect(ovWorker.latest_success_scan).toBeNull()

    // 4. Target snapshot GET
    const snapshotRes = await request(app)
      .get(`/api/dependencies/targets/${targetWithFailure}/snapshot`)
      .set('Cookie', sessionCookie)
    expect(snapshotRes.status).toBe(200)
    expect(snapshotRes.body.latest_scan.id).toBe(failedScanId)
    expect(snapshotRes.body.latest_success_scan.id).toBe(successScanId)
    expect(snapshotRes.body.target.latest_scan.id).toBe(failedScanId)
    expect(snapshotRes.body.target.latest_success_scan.id).toBe(successScanId)

    const workerSnapshotRes = await request(app)
      .get(`/api/dependencies/targets/${targetFailedOnly}/snapshot`)
      .set('Cookie', sessionCookie)
    expect(workerSnapshotRes.status).toBe(200)
    expect(workerSnapshotRes.body.latest_scan.id).toBe(onlyFailedScanId)
    expect(workerSnapshotRes.body.latest_success_scan).toBeNull()
  })

  it('aggregates Project Hub last_scan_status using failed > running > success > null precedence', async () => {
    const failVsSuccess = await createProject('FailVsSuccess', 'FVS')
    const failTarget = seedTarget(failVsSuccess, 'Old Fail')
    const passTarget = seedTarget(failVsSuccess, 'New Pass')
    seedScan({
      targetId: failTarget,
      status: 'failed',
      startedAt: '2026-12-20T09:00:00.000Z',
    })
    seedScan({
      targetId: passTarget,
      status: 'success',
      startedAt: '2026-12-21T12:00:00.000Z',
    })

    const runVsSuccess = await createProject('RunVsSuccess', 'RVS')
    const runTarget = seedTarget(runVsSuccess, 'Old Run')
    const okTarget = seedTarget(runVsSuccess, 'New Ok')
    seedScan({
      targetId: runTarget,
      status: 'running',
      startedAt: '2026-12-20T09:00:00.000Z',
    })
    seedScan({
      targetId: okTarget,
      status: 'success',
      startedAt: '2026-12-21T12:00:00.000Z',
    })

    const failVsRun = await createProject('FailVsRun', 'FVR')
    const fvrFail = seedTarget(failVsRun, 'Old Fail 2')
    const fvrRun = seedTarget(failVsRun, 'New Run 2')
    seedScan({
      targetId: fvrFail,
      status: 'failed',
      startedAt: '2026-12-20T09:00:00.000Z',
    })
    seedScan({
      targetId: fvrRun,
      status: 'running',
      startedAt: '2026-12-21T12:00:00.000Z',
    })

    const successVsNull = await createProject('SuccessVsNull', 'SVN')
    const svnPass = seedTarget(successVsNull, 'Pass Only')
    seedTarget(successVsNull, 'Never Scanned')
    seedScan({
      targetId: svnPass,
      status: 'success',
      startedAt: '2026-12-21T12:00:00.000Z',
    })

    const nullOnly = await createProject('NullOnly', 'NUL')
    seedTarget(nullOnly, 'Unscanned Target')

    const res = await request(app).get('/api/project-hub/summaries').set('Cookie', sessionCookie)
    expect(res.status).toBe(200)

    const byId = new Map<
      number,
      { dependencies: { last_scan_status: string | null; last_scan_at: string | null } }
    >(
      (
        res.body.projects as Array<{
          id: number
          dependencies: { last_scan_status: string | null; last_scan_at: string | null }
        }>
      ).map((p) => [p.id, p]),
    )

    expect(byId.get(failVsSuccess)?.dependencies.last_scan_status).toBe('failed')
    expect(byId.get(failVsSuccess)?.dependencies.last_scan_at).toBe('2026-12-21T12:00:00.000Z')

    expect(byId.get(runVsSuccess)?.dependencies.last_scan_status).toBe('running')
    expect(byId.get(runVsSuccess)?.dependencies.last_scan_at).toBe('2026-12-21T12:00:00.000Z')

    expect(byId.get(failVsRun)?.dependencies.last_scan_status).toBe('failed')
    expect(byId.get(failVsRun)?.dependencies.last_scan_at).toBe('2026-12-21T12:00:00.000Z')

    expect(byId.get(successVsNull)?.dependencies.last_scan_status).toBe('success')
    expect(byId.get(nullOnly)?.dependencies.last_scan_status).toBeNull()
  })

  it('surfaces running status in Project Hub for a live running dependency_scans row', async () => {
    const projectId = await createProject('LiveRunProj', 'LRP')
    const targetId = seedTarget(projectId, 'Live Running Target')

    // Previous completed scan left dependency_targets.last_scan_status = 'success'
    seedScan({
      targetId,
      status: 'success',
      startedAt: '2026-12-21T10:00:00.000Z',
    })

    // Live scan inserted directly with status = 'running' without updating target column
    db.prepare(
      `INSERT INTO dependency_scans (target_id, status, trigger_type, started_at)
       VALUES (?, 'running', 'manual', ?)`,
    ).run(targetId, '2026-12-22T10:00:00.000Z')

    const res = await request(app).get('/api/project-hub/summaries').set('Cookie', sessionCookie)
    expect(res.status).toBe(200)

    const summary = (
      res.body.projects as Array<{
        id: number
        dependencies: { last_scan_status: string | null }
      }>
    ).find((p) => p.id === projectId)

    expect(summary?.dependencies.last_scan_status).toBe('running')
  })
})
