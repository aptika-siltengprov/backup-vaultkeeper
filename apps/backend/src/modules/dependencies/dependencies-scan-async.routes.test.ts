import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest'
import request from 'supertest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Express } from 'express'
import { buildApp } from '../../test-utils/build-app.js'

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

async function waitForScanStatus(
  app: Express,
  sessionCookie: string,
  targetId: number,
  expectedStatus: 'success' | 'failed',
): Promise<void> {
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const res = await request(app)
      .get(`/api/dependencies/targets/${targetId}/snapshot`)
      .set('Cookie', sessionCookie)
    if (res.status === 200 && res.body.latest_scan?.status === expectedStatus) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error(`Timed out waiting for target ${targetId} scan to reach ${expectedStatus}`)
}

describe('Async manual dependency scans (POST /api/dependencies/targets/:targetId/scan)', () => {
  let app: Express
  let sessionCookie: string
  let allowedRoot: string
  let dbModule: typeof import('../../db.js')
  let totalManualScanRequests = 0

  beforeAll(async () => {
    allowedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-dep-async-'))
    process.env.DEPENDENCY_LOCAL_ROOTS = allowedRoot
    app = await buildApp('full')
    dbModule = await import('../../db.js')

    const testEmail = `deps-async-test-${Date.now()}@mail.local`
    const { createUser } = await import('../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Deps Async User',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  afterAll(() => {
    vi.unstubAllGlobals()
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

  function createLocalNodeRepo(dirName: string, withManifest = true): string {
    const repoDir = path.join(allowedRoot, dirName)
    fs.mkdirSync(repoDir, { recursive: true })
    if (withManifest) {
      fs.writeFileSync(
        path.join(repoDir, 'package.json'),
        JSON.stringify({
          name: dirName,
          version: '1.0.0',
          dependencies: { lodash: '4.17.20' },
        }),
      )
    }
    return repoDir
  }

  async function createProject(name = 'Async App', key = 'ASYN'): Promise<number> {
    const res = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name, key })
    expect(res.status).toBe(201)
    return res.body.id as number
  }

  async function createTarget(projectId: number, name: string, localPath: string): Promise<number> {
    const res = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({
        name,
        source_type: 'local',
        ecosystem: 'node',
        local_path: localPath,
      })
    expect(res.status).toBe(201)
    return res.body.id as number
  }

  async function postManualScan(targetId: number) {
    totalManualScanRequests += 1
    return request(app)
      .post(`/api/dependencies/targets/${targetId}/scan`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
  }

  it('returns 202 Accepted immediately with a running scan record and completes asynchronously', async () => {
    const projectId = await createProject()
    const targetId = await createTarget(projectId, 'Web', createLocalNodeRepo('repo-async-1'))
    const deferred = createDeferred<Response>()

    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (input) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
        if (url.includes('registry.npmjs.org')) {
          return deferred.promise
        }
        return new Response(JSON.stringify({ results: [{}] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }),
    )

    const scanRes = await postManualScan(targetId)
    expect(scanRes.status).toBe(202)
    expect(scanRes.body).toMatchObject({
      target_id: targetId,
      status: 'running',
      trigger_type: 'manual',
    })

    // Same target while running should fail fast with 409 Conflict
    const dupRes = await postManualScan(targetId)
    expect(dupRes.status).toBe(409)

    deferred.resolve(
      new Response(JSON.stringify({ 'dist-tags': { latest: '4.17.21' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/vnd.npm.install-v1+json' },
      }),
    )

    await waitForScanStatus(app, sessionCookie, targetId, 'success')
  })

  it('enforces a global cap of 2 concurrent scans across all targets and releases slots in finally', async () => {
    const projectId = await createProject('Cap App', 'CAP')
    const target1 = await createTarget(projectId, 'T1', createLocalNodeRepo('repo-cap-1'))
    const target2 = await createTarget(projectId, 'T2', createLocalNodeRepo('repo-cap-2'))
    const target3 = await createTarget(projectId, 'T3', createLocalNodeRepo('repo-cap-3'))
    const target4 = await createTarget(projectId, 'T4', createLocalNodeRepo('repo-cap-4', false))

    const d1 = createDeferred<void>()
    const d2 = createDeferred<void>()
    let npmCallCount = 0

    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (input) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
        if (url.includes('registry.npmjs.org')) {
          npmCallCount += 1
          if (npmCallCount === 1) await d1.promise
          else if (npmCallCount === 2) await d2.promise
          return new Response(JSON.stringify({ 'dist-tags': { latest: '4.17.21' } }), {
            status: 200,
            headers: { 'Content-Type': 'application/vnd.npm.install-v1+json' },
          })
        }
        return new Response(JSON.stringify({ results: [{}] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }),
    )

    const res1 = await postManualScan(target1)
    const res2 = await postManualScan(target2)
    expect(res1.status).toBe(202)
    expect(res2.status).toBe(202)

    // Global cap reached -> 3rd distinct target gets 429 immediately
    const res3 = await postManualScan(target3)
    expect(res3.status).toBe(429)
    expect(res3.body.message).toMatch(/concurrent/i)

    // Complete first two scans so their slots are released
    d1.resolve()
    d2.resolve()
    await waitForScanStatus(app, sessionCookie, target1, 'success')
    await waitForScanStatus(app, sessionCookie, target2, 'success')

    // Failing scan should still release its slot cleanly in finally
    const res4 = await postManualScan(target4)
    expect(res4.status).toBe(202)
    await waitForScanStatus(app, sessionCookie, target4, 'failed')

    const afterFailure = await postManualScan(target3)
    expect(afterFailure.status).toBe(202)
    await waitForScanStatus(app, sessionCookie, target3, 'success')
  })

  it('enforces a dedicated 20 req / 15 min rate limiter on manual scan triggers', async () => {
    const projectId = await createProject('Rate App', 'RATE')
    const targetId = await createTarget(
      projectId,
      'Missing',
      createLocalNodeRepo('repo-rate', false),
    )

    while (totalManualScanRequests < 20) {
      const res = await postManualScan(targetId)
      expect([202, 409, 429]).toContain(res.status)
    }

    const rateLimitedRes = await postManualScan(targetId)
    expect(rateLimitedRes.status).toBe(429)
    expect(rateLimitedRes.body.message).toMatch(/too many/i)
  })
})
