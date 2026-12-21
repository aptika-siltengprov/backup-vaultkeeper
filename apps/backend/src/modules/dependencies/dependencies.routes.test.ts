import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import request from 'supertest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Express } from 'express'
import { buildApp } from '../../test-utils/build-app.js'

describe('Dependency Tracking API Endpoints (HTTP + SQLite seam)', () => {
  let app: Express
  let sessionCookie: string
  let allowedRoot: string
  let dbModule: typeof import('../../db.js')

  beforeAll(async () => {
    allowedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-dep-roots-'))
    process.env.DEPENDENCY_LOCAL_ROOTS = allowedRoot
    app = await buildApp('full')
    dbModule = await import('../../db.js')

    const testEmail = `deps-routes-test-${Date.now()}@mail.local`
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

  afterAll(() => {
    delete process.env.DEPENDENCY_LOCAL_ROOTS
    fs.rmSync(allowedRoot, { recursive: true, force: true })
  })

  beforeEach(() => {
    dbModule.db.prepare('DELETE FROM dependency_vulnerabilities').run()
    dbModule.db.prepare('DELETE FROM dependency_packages').run()
    dbModule.db.prepare('DELETE FROM dependency_scans').run()
    dbModule.db.prepare('DELETE FROM dependency_targets').run()
    dbModule.db.prepare('DELETE FROM project_tags').run()
    dbModule.db.prepare('DELETE FROM tags').run()
    dbModule.db.prepare('DELETE FROM projects').run()
  })

  async function createProject(name = 'Web App', key = 'WEB'): Promise<number> {
    const res = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name, key })
    expect(res.status).toBe(201)
    return res.body.id as number
  }

  describe('Auth guard', () => {
    it('returns 401 for all /api/dependencies endpoints when unauthenticated', async () => {
      expect((await request(app).get('/api/dependencies/projects/1/targets')).status).toBe(401)
      expect(
        (
          await request(app)
            .post('/api/dependencies/projects/1/targets')
            .send({ name: 'Frontend', source_type: 'local', ecosystem: 'node', local_path: '/tmp' })
        ).status,
      ).toBe(401)
      expect((await request(app).get('/api/dependencies/targets/1')).status).toBe(401)
      expect(
        (await request(app).put('/api/dependencies/targets/1').send({ name: 'X' })).status,
      ).toBe(401)
      expect((await request(app).delete('/api/dependencies/targets/1')).status).toBe(401)
      expect((await request(app).post('/api/dependencies/targets/1/scan')).status).toBe(401)
      expect((await request(app).get('/api/dependencies/targets/1/snapshot')).status).toBe(401)
    })
  })

  describe('CRUD and validation for local Node Dependency Targets', () => {
    it('creates, lists, edits, and deletes multiple local Node targets including subpath', async () => {
      const projectId = await createProject('Monorepo', 'MONO')
      const repoPath = path.join(allowedRoot, 'monorepo')

      const createFrontend = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Frontend',
          source_type: 'local',
          ecosystem: 'node',
          local_path: repoPath,
          subpath: 'apps/web',
        })
      expect(createFrontend.status).toBe(201)
      expect(createFrontend.body).toMatchObject({
        project_id: projectId,
        name: 'Frontend',
        source_type: 'local',
        ecosystem: 'node',
        local_path: repoPath,
        subpath: 'apps/web',
        schedule: 'manual',
        last_scan_at: null,
        last_scan_status: null,
      })

      const createWorker = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Worker',
          source_type: 'local',
          ecosystem: 'node',
          local_path: repoPath,
          subpath: 'apps/worker',
        })
      expect(createWorker.status).toBe(201)

      const listRes = await request(app)
        .get(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
      expect(listRes.status).toBe(200)
      expect(listRes.body).toHaveLength(2)

      const targetId = createFrontend.body.id as number
      const updateRes = await request(app)
        .put(`/api/dependencies/targets/${targetId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Web Frontend', subpath: 'packages/web' })
      expect(updateRes.status).toBe(200)
      expect(updateRes.body).toMatchObject({
        id: targetId,
        name: 'Web Frontend',
        subpath: 'packages/web',
      })

      const getRes = await request(app)
        .get(`/api/dependencies/targets/${targetId}`)
        .set('Cookie', sessionCookie)
      expect(getRes.status).toBe(200)
      expect(getRes.body.name).toBe('Web Frontend')

      const deleteRes = await request(app)
        .delete(`/api/dependencies/targets/${targetId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(deleteRes.status).toBe(200)

      const listAfter = await request(app)
        .get(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
      expect(listAfter.body).toHaveLength(1)
    })

    it('rejects invalid payloads and path/subpath traversal outside DEPENDENCY_LOCAL_ROOTS', async () => {
      const projectId = await createProject('Safe App', 'SAFE')

      const missingName = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: '',
          source_type: 'local',
          ecosystem: 'node',
          local_path: path.join(allowedRoot, 'app'),
        })
      expect(missingName.status).toBe(400)

      const outsideRoot = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Escape',
          source_type: 'local',
          ecosystem: 'node',
          local_path: '/etc',
        })
      expect(outsideRoot.status).toBe(400)

      const traversalInPath = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'DotDot Path',
          source_type: 'local',
          ecosystem: 'node',
          local_path: path.join(allowedRoot, '..', 'outside'),
        })
      expect(traversalInPath.status).toBe(400)

      const traversalInSubpath = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'DotDot Subpath',
          source_type: 'local',
          ecosystem: 'node',
          local_path: path.join(allowedRoot, 'repo'),
          subpath: '../../etc',
        })
      expect(traversalInSubpath.status).toBe(400)
    })

    it('rejects local-path targets when DEPENDENCY_LOCAL_ROOTS is unset', async () => {
      const prev = process.env.DEPENDENCY_LOCAL_ROOTS
      process.env.DEPENDENCY_LOCAL_ROOTS = ''
      const unconfiguredApp = await buildApp('full')
      const unconfiguredDb = await import('../../db.js')
      const testEmail = `deps-no-roots-${Date.now()}@mail.local`
      const { createUser } = await import('../../platform/index.js')
      await createUser({ email: testEmail, password: 'password123', name: 'No Roots' })
      const signInRes = await request(unconfiguredApp)
        .post('/api/auth/ba/sign-in/email')
        .send({ email: testEmail, password: 'password123' })
      const cookies = signInRes.headers['set-cookie']
      const cookie = Array.isArray(cookies) ? cookies.join('; ') : cookies

      try {
        const projRes = await request(unconfiguredApp)
          .post('/api/projects')
          .set('Cookie', cookie)
          .set('Origin', 'http://localhost:5173')
          .send({ name: 'NoRoot', key: 'NRT' })
        const projectId = projRes.body.id as number

        const createRes = await request(unconfiguredApp)
          .post(`/api/dependencies/projects/${projectId}/targets`)
          .set('Cookie', cookie)
          .set('Origin', 'http://localhost:5173')
          .send({
            name: 'Local',
            source_type: 'local',
            ecosystem: 'node',
            local_path: path.join(allowedRoot, 'app'),
          })
        expect(createRes.status).toBe(400)
        expect(createRes.body.message).toMatch(/DEPENDENCY_LOCAL_ROOTS/i)
        unconfiguredDb.db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
      } finally {
        process.env.DEPENDENCY_LOCAL_ROOTS = prev
        app = await buildApp('full')
        dbModule = await import('../../db.js')
      }
    })
  })

  describe('Project Archive and Permanent Delete lifecycle', () => {
    it('rejects mutations and manual scans on archived projects and cascades permanent delete', async () => {
      const projectId = await createProject('Lifecycle App', 'LIFE')
      const repoPath = path.join(allowedRoot, 'life-app')

      const createRes = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'API',
          source_type: 'local',
          ecosystem: 'node',
          local_path: repoPath,
        })
      expect(createRes.status).toBe(201)
      const targetId = createRes.body.id as number

      const now = new Date().toISOString()
      dbModule.db
        .prepare(
          `INSERT INTO dependency_scans (target_id, status, trigger_type, started_at, finished_at)
           VALUES (?, 'success', 'manual', ?, ?)`,
        )
        .run(targetId, now, now)
      dbModule.db
        .prepare(
          `INSERT INTO dependency_packages (target_id, name, current_version, latest_version, update_type, is_direct, is_dev, ecosystem)
           VALUES (?, 'lodash', '4.17.20', '4.17.21', 'patch', 1, 0, 'node')`,
        )
        .run(targetId)
      dbModule.db
        .prepare(
          `INSERT INTO dependency_vulnerabilities (target_id, package_name, installed_version, advisory_id, aliases_json, severity, fixed_version, summary, reference_url)
           VALUES (?, 'lodash', '4.17.20', 'GHSA-1234', '[]', 'high', '4.17.21', 'Prototype pollution', 'https://osv.dev/vulnerability/GHSA-1234')`,
        )
        .run(targetId)

      // Archive project
      const archiveRes = await request(app)
        .put(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: true })
      expect(archiveRes.status).toBe(200)

      // Mutations and manual scan rejected
      const createArchived = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Second',
          source_type: 'local',
          ecosystem: 'node',
          local_path: repoPath,
        })
      expect(createArchived.status).toBe(400)

      const updateArchived = await request(app)
        .put(`/api/dependencies/targets/${targetId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Renamed' })
      expect(updateArchived.status).toBe(400)

      const deleteArchived = await request(app)
        .delete(`/api/dependencies/targets/${targetId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(deleteArchived.status).toBe(400)

      const scanArchived = await request(app)
        .post(`/api/dependencies/targets/${targetId}/scan`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(scanArchived.status).toBe(400)

      // Read-only snapshot still accessible
      const snapshotRes = await request(app)
        .get(`/api/dependencies/targets/${targetId}/snapshot`)
        .set('Cookie', sessionCookie)
      expect(snapshotRes.status).toBe(200)
      expect(snapshotRes.body.packages).toHaveLength(1)
      expect(snapshotRes.body.vulnerabilities).toHaveLength(1)
      expect(snapshotRes.body.scans).toHaveLength(1)

      // Permanent Delete cascades all dependency tables
      const permDelRes = await request(app)
        .delete(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(permDelRes.status).toBe(204)

      expect(
        dbModule.db
          .prepare('SELECT id FROM dependency_targets WHERE project_id = ?')
          .all(projectId),
      ).toHaveLength(0)
      expect(
        dbModule.db.prepare('SELECT id FROM dependency_scans WHERE target_id = ?').all(targetId),
      ).toHaveLength(0)
      expect(
        dbModule.db.prepare('SELECT id FROM dependency_packages WHERE target_id = ?').all(targetId),
      ).toHaveLength(0)
      expect(
        dbModule.db
          .prepare('SELECT id FROM dependency_vulnerabilities WHERE target_id = ?')
          .all(targetId),
      ).toHaveLength(0)
    })

    it('creates and updates go and php targets and rejects unsupported ecosystems', async () => {
      const projectId = await createProject('Polyglot', 'POLY')
      const repoPath = path.join(allowedRoot, 'polyglot')

      const createGo = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Go Service',
          source_type: 'local',
          ecosystem: 'go',
          local_path: repoPath,
          subpath: 'services/api',
        })
      expect(createGo.status).toBe(201)
      expect(createGo.body.ecosystem).toBe('go')

      const updateToPhp = await request(app)
        .put(`/api/dependencies/targets/${createGo.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ ecosystem: 'php', name: 'PHP Service' })
      expect(updateToPhp.status).toBe(200)
      expect(updateToPhp.body.ecosystem).toBe('php')
      expect(updateToPhp.body.name).toBe('PHP Service')

      const invalid = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Rust Service',
          source_type: 'local',
          ecosystem: 'rust',
          local_path: repoPath,
        })
      expect(invalid.status).toBe(400)
    })
  })
})
