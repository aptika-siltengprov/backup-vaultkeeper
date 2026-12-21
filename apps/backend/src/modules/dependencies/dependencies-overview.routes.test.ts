import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../test-utils/build-app.js'
import { db } from '../../db.js'

function seedScan(params: {
  targetId: number
  status: 'success' | 'failed'
  triggerType?: 'manual' | 'scheduled'
  outdatedMajor?: number
  outdatedMinor?: number
  outdatedPatch?: number
  vulnCritical?: number
  vulnHigh?: number
  vulnMedium?: number
  vulnLow?: number
  startedAt: string
  finishedAt?: string | null
  errorMessage?: string | null
}): void {
  db.prepare(
    `INSERT INTO dependency_scans (
       target_id, status, trigger_type, total_packages, direct_packages,
       outdated_major, outdated_minor, outdated_patch,
       vuln_critical, vuln_high, vuln_medium, vuln_low,
       error_message, started_at, finished_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    params.targetId,
    params.status,
    params.triggerType ?? 'manual',
    10,
    5,
    params.outdatedMajor ?? 0,
    params.outdatedMinor ?? 0,
    params.outdatedPatch ?? 0,
    params.vulnCritical ?? 0,
    params.vulnHigh ?? 0,
    params.vulnMedium ?? 0,
    params.vulnLow ?? 0,
    params.errorMessage ?? null,
    params.startedAt,
    params.finishedAt ?? params.startedAt,
  )

  db.prepare(
    'UPDATE dependency_targets SET last_scan_at = ?, last_scan_status = ? WHERE id = ?',
  ).run(params.finishedAt ?? params.startedAt, params.status, params.targetId)
}

function seedTarget(params: {
  projectId: number
  name: string
  ecosystem: 'node' | 'go' | 'php'
  sourceType?: 'local' | 'git'
  repoUrl?: string | null
  localPath?: string | null
  branch?: string | null
  schedule?: 'manual' | 'daily' | 'weekly'
}): number {
  const now = new Date().toISOString()
  const info = db
    .prepare(
      `INSERT INTO dependency_targets (
         project_id, name, source_type, ecosystem, repo_url, branch, local_path, schedule,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      params.projectId,
      params.name,
      params.sourceType ?? 'git',
      params.ecosystem,
      params.sourceType === 'local'
        ? null
        : (params.repoUrl ?? `https://github.com/org/${params.name}.git`),
      params.branch ?? null,
      params.localPath ?? null,
      params.schedule ?? 'daily',
      now,
      now,
    )
  return Number(info.lastInsertRowid)
}

describe('Dependencies Overview & Project Hub Summary API', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `deps-overview-${Date.now()}@mail.local`
    const { createUser } = await import('../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Deps User',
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
    db.prepare('DELETE FROM git_credentials').run()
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

  it('requires authentication for GET /api/dependencies/overview', async () => {
    const res = await request(app).get('/api/dependencies/overview')
    expect(res.status).toBe(401)
  })

  it('includes aggregated dependencies summaries in Project Hub summaries', async () => {
    const configuredProjectId = await createProject('Alpha', 'ALP')
    const emptyProjectId = await createProject('Beta', 'BET')

    const nodeTargetId = seedTarget({
      projectId: configuredProjectId,
      name: 'Web App',
      ecosystem: 'node',
    })
    seedScan({
      targetId: nodeTargetId,
      status: 'success',
      outdatedMajor: 1,
      outdatedMinor: 2,
      outdatedPatch: 3,
      vulnCritical: 1,
      vulnHigh: 2,
      vulnMedium: 0,
      vulnLow: 1,
      startedAt: '2026-12-20T10:00:00.000Z',
    })
    // A subsequent failed scan should update last_scan_status/at while preserving last good counts
    seedScan({
      targetId: nodeTargetId,
      status: 'failed',
      startedAt: '2026-12-21T06:00:00.000Z',
      errorMessage: 'Network timeout',
    })

    const goTargetId = seedTarget({
      projectId: configuredProjectId,
      name: 'API Service',
      ecosystem: 'go',
    })
    seedScan({
      targetId: goTargetId,
      status: 'success',
      outdatedMajor: 0,
      outdatedMinor: 1,
      outdatedPatch: 4,
      vulnCritical: 0,
      vulnHigh: 1,
      vulnMedium: 2,
      vulnLow: 0,
      startedAt: '2026-12-20T12:00:00.000Z',
    })

    const res = await request(app).get('/api/project-hub/summaries').set('Cookie', sessionCookie)

    expect(res.status).toBe(200)
    const projects = (res.body as { projects: Array<{ id: number; dependencies: unknown }> })
      .projects
    const alpha = projects.find((p) => p.id === configuredProjectId)
    const beta = projects.find((p) => p.id === emptyProjectId)

    expect(alpha?.dependencies).toEqual({
      configured: true,
      target_count: 2,
      outdated_major: 1,
      outdated_minor: 3,
      outdated_patch: 7,
      vuln_critical: 1,
      vuln_high: 3,
      vuln_medium: 2,
      vuln_low: 1,
      vuln_unknown: 0,
      last_scan_status: 'failed',
      last_scan_at: '2026-12-21T06:00:00.000Z',
    })

    expect(beta?.dependencies).toEqual({
      configured: false,
      target_count: 0,
      outdated_major: 0,
      outdated_minor: 0,
      outdated_patch: 0,
      vuln_critical: 0,
      vuln_high: 0,
      vuln_medium: 0,
      vuln_low: 0,
      vuln_unknown: 0,
      last_scan_status: null,
      last_scan_at: null,
    })
  })

  it('lists active targets across active projects and excludes archived projects until restored', async () => {
    const activeId = await createProject('Active App', 'ACT')
    const archivedId = await createProject('Archived App', 'ARC')

    const activeTargetId = seedTarget({
      projectId: activeId,
      name: 'Frontend',
      ecosystem: 'node',
    })
    seedScan({
      targetId: activeTargetId,
      status: 'success',
      outdatedMajor: 2,
      outdatedMinor: 1,
      outdatedPatch: 0,
      vulnHigh: 1,
      startedAt: '2026-12-20T09:00:00.000Z',
    })

    const archivedTargetId = seedTarget({
      projectId: archivedId,
      name: 'Legacy PHP',
      ecosystem: 'php',
    })
    seedScan({
      targetId: archivedTargetId,
      status: 'success',
      vulnCritical: 3,
      startedAt: '2026-12-20T08:00:00.000Z',
    })

    // Archive the second project
    const archiveRes = await request(app)
      .put(`/api/projects/${archivedId}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })
    expect(archiveRes.status).toBe(200)

    const overviewArchived = await request(app)
      .get('/api/dependencies/overview')
      .set('Cookie', sessionCookie)
    expect(overviewArchived.status).toBe(200)
    expect(overviewArchived.body.targets).toHaveLength(1)
    expect(overviewArchived.body.targets[0].id).toBe(activeTargetId)
    expect(overviewArchived.body.targets[0].project_name).toBe('Active App')
    expect(overviewArchived.body.totals).toMatchObject({
      target_count: 1,
      project_count: 1,
      outdated_major: 2,
      outdated_minor: 1,
      outdated_patch: 0,
      vuln_critical: 0,
      vuln_high: 1,
      vuln_medium: 0,
      vuln_low: 0,
    })
    expect(overviewArchived.body.projects).toEqual([
      { id: activeId, name: 'Active App', key: 'ACT' },
    ])

    // Unarchive / restore
    const restoreRes = await request(app)
      .put(`/api/projects/${archivedId}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: false })
    expect(restoreRes.status).toBe(200)

    const overviewRestored = await request(app)
      .get('/api/dependencies/overview')
      .set('Cookie', sessionCookie)
    expect(overviewRestored.status).toBe(200)
    expect(overviewRestored.body.targets).toHaveLength(2)
    expect(overviewRestored.body.totals.vuln_critical).toBe(3)
    expect(overviewRestored.body.totals.project_count).toBe(2)
  })

  it('filters global overview by ecosystem, projectId, severity, and search', async () => {
    const alphaId = await createProject('Alpha Core', 'ALP')
    const betaId = await createProject('Beta Tools', 'BET')

    const nodeTarget = seedTarget({ projectId: alphaId, name: 'Web Dashboard', ecosystem: 'node' })
    seedScan({
      targetId: nodeTarget,
      status: 'success',
      outdatedMajor: 1,
      vulnCritical: 1,
      vulnHigh: 0,
      startedAt: '2026-12-20T10:00:00.000Z',
    })

    const goTarget = seedTarget({ projectId: alphaId, name: 'Sync Daemon', ecosystem: 'go' })
    seedScan({
      targetId: goTarget,
      status: 'success',
      outdatedPatch: 2,
      vulnHigh: 2,
      startedAt: '2026-12-20T11:00:00.000Z',
    })

    const phpTarget = seedTarget({ projectId: betaId, name: 'Admin Portal', ecosystem: 'php' })
    seedScan({
      targetId: phpTarget,
      status: 'success',
      outdatedMinor: 3,
      startedAt: '2026-12-20T12:00:00.000Z',
    })

    const targetIds = (body: unknown): number[] =>
      (body as { targets: Array<{ id: number }> }).targets.map((t) => t.id)

    const byEcosystem = await request(app)
      .get('/api/dependencies/overview?ecosystem=go')
      .set('Cookie', sessionCookie)
    expect(byEcosystem.status).toBe(200)
    expect(targetIds(byEcosystem.body)).toEqual([goTarget])

    const byProject = await request(app)
      .get(`/api/dependencies/overview?projectId=${betaId}`)
      .set('Cookie', sessionCookie)
    expect(byProject.status).toBe(200)
    expect(targetIds(byProject.body)).toEqual([phpTarget])

    const byVulnAny = await request(app)
      .get('/api/dependencies/overview?severity=any')
      .set('Cookie', sessionCookie)
    expect(byVulnAny.status).toBe(200)
    expect(targetIds(byVulnAny.body).sort()).toEqual([nodeTarget, goTarget].sort())

    const byVulnCritical = await request(app)
      .get('/api/dependencies/overview?severity=critical')
      .set('Cookie', sessionCookie)
    expect(byVulnCritical.status).toBe(200)
    expect(targetIds(byVulnCritical.body)).toEqual([nodeTarget])

    const byVulnNone = await request(app)
      .get('/api/dependencies/overview?severity=none')
      .set('Cookie', sessionCookie)
    expect(byVulnNone.status).toBe(200)
    expect(targetIds(byVulnNone.body)).toEqual([phpTarget])

    const bySearch = await request(app)
      .get('/api/dependencies/overview?search=daemon')
      .set('Cookie', sessionCookie)
    expect(bySearch.status).toBe(200)
    expect(targetIds(bySearch.body)).toEqual([goTarget])
  })
})
