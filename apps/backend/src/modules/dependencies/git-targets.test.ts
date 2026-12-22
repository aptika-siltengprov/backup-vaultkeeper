import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest'
import request from 'supertest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Express } from 'express'
import { buildApp } from '../../test-utils/build-app.js'
import type { GitSourceFetchRequest, GitSourceFetcher } from './git-source-fetcher.js'

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function createStubFetch(): typeof fetch {
  return async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('https://registry.npmjs.org/')) {
      return createJsonResponse({ 'dist-tags': { latest: '4.19.0' }, versions: { '4.19.0': {} } })
    }
    if (url === 'https://api.osv.dev/v1/querybatch') {
      return createJsonResponse({ results: [{ vulns: [] }] })
    }
    throw new Error(`Unexpected fetch URL in test: ${url}`)
  }
}

describe('Git-backed Dependency Targets (HTTP + SQLite + gitFetcher seam)', () => {
  let app: Express
  let sessionCookie: string
  let dbModule: typeof import('../../db.js')
  let configModule: typeof import('../../config/index.js')
  let targetsModule: typeof import('./dependency-targets.store.js')
  let targetsWriteModule: typeof import('./dependency-targets.write.js')
  let scannerModule: typeof import('./scanner.service.js')
  let gitFetcherModule: typeof import('./git-source-fetcher.js')
  let gitCredsModule: typeof import('./git-credentials.store.js')
  let projectId: number
  let tempDirs: string[] = []

  beforeAll(async () => {
    app = await buildApp('full')
    dbModule = await import('../../db.js')
    configModule = await import('../../config/index.js')
    targetsModule = await import('./dependency-targets.store.js')
    targetsWriteModule = await import('./dependency-targets.write.js')
    scannerModule = await import('./scanner.service.js')
    gitFetcherModule = await import('./git-source-fetcher.js')
    gitCredsModule = await import('./git-credentials.store.js')

    const testEmail = `git-targets-test-${Date.now()}@mail.local`
    const { createUser } = await import('../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Git Targets User',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    dbModule.db.prepare('DELETE FROM dependency_vulnerabilities').run()
    dbModule.db.prepare('DELETE FROM dependency_packages').run()
    dbModule.db.prepare('DELETE FROM dependency_scans').run()
    dbModule.db.prepare('DELETE FROM dependency_targets').run()
    dbModule.db.prepare('DELETE FROM git_credentials').run()
    dbModule.db.prepare('DELETE FROM projects').run()

    const now = new Date().toISOString()
    const info = dbModule.db
      .prepare(
        `INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, created_at, updated_at)
         VALUES ('Git Test Project', 'GIT', '🐙', '', 0, ?, ?)`,
      )
      .run(now, now)
    projectId = Number(info.lastInsertRowid)
    tempDirs = []
  })

  afterEach(() => {
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
    tempDirs = []
  })

  function authed() {
    return {
      Cookie: sessionCookie,
      Origin: 'http://localhost:5173',
    }
  }

  function createFixtureDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-git-test-fixture-'))
    tempDirs.push(dir)
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({
        name: 'git-sample-app',
        dependencies: { express: '^4.18.2' },
      }),
    )
    fs.writeFileSync(
      path.join(dir, 'package-lock.json'),
      JSON.stringify({
        name: 'git-sample-app',
        lockfileVersion: 3,
        packages: {
          '': { name: 'git-sample-app', dependencies: { express: '^4.18.2' } },
          'node_modules/express': { version: '4.18.2' },
        },
      }),
    )
    return dir
  }

  it('creates and edits git targets with optional branch, subpath, and git credential', async () => {
    const credRes = await request(app).post('/api/git-credentials').set(authed()).send({
      label: 'GitHub PAT',
      username: 'octocat',
      allowed_origin: 'https://github.com',
      token: 'ghp_secret_token_123',
    })
    expect(credRes.status).toBe(201)

    const createRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Remote API',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/acme/remote-api.git',
        subpath: 'apps/api',
        git_credential_id: credRes.body.id,
        schedule: 'daily',
      })

    expect(createRes.status).toBe(201)
    expect(createRes.body).toMatchObject({
      name: 'Remote API',
      source_type: 'git',
      ecosystem: 'node',
      repo_url: 'https://github.com/acme/remote-api.git',
      branch: null,
      subpath: 'apps/api',
      git_credential_id: credRes.body.id,
      local_path: null,
      schedule: 'daily',
    })

    const updateRes = await request(app)
      .put(`/api/dependencies/targets/${createRes.body.id}`)
      .set(authed())
      .send({
        branch: 'release/v2',
        subpath: 'services/api',
      })

    expect(updateRes.status).toBe(200)
    expect(updateRes.body).toMatchObject({
      branch: 'release/v2',
      subpath: 'services/api',
      repo_url: 'https://github.com/acme/remote-api.git',
      git_credential_id: credRes.body.id,
    })
  })

  it('rejects git targets with embedded credentials, invalid scheme, or traversal subpath', async () => {
    const embeddedRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Embedded Creds',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://user:secret@github.com/acme/repo.git',
      })
    expect(embeddedRes.status).toBe(400)

    const sshRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'SSH Repo',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'ssh://git@github.com/acme/repo.git',
      })
    expect(sshRes.status).toBe(400)

    const traversalRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Traversal Repo',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/acme/repo.git',
        subpath: '../outside',
      })
    expect(traversalRes.status).toBe(400)
  })

  it('rejects git target URLs blocked by SSRF guard when SSRF_GUARD_ENABLED is true', async () => {
    const prevSsrf = configModule.config.ssrfGuardEnabled
    configModule.config.ssrfGuardEnabled = true
    try {
      const res = await request(app)
        .post(`/api/dependencies/projects/${projectId}/targets`)
        .set(authed())
        .send({
          name: 'Internal Git',
          source_type: 'git',
          ecosystem: 'node',
          repo_url: 'http://127.0.0.1/internal/repo.git',
        })

      expect(res.status).toBe(400)
      expect(res.body.message).toMatch(/blocked network range/i)

      const valid = await targetsWriteModule.createTarget(
        projectId,
        {
          name: 'Public Git',
          source_type: 'git',
          ecosystem: 'node',
          repo_url: 'https://github.com/acme/public.git',
          schedule: 'manual',
        },
        { validateRepoUrlNotSSRF: async () => undefined },
      )
      const updateRes = await request(app)
        .put(`/api/dependencies/targets/${valid.id}`)
        .set(authed())
        .send({ repo_url: 'http://127.0.0.1/internal/repo.git' })
      expect(updateRes.status).toBe(400)
      expect(updateRes.body.message).toMatch(/blocked network range/i)
    } finally {
      configModule.config.ssrfGuardEnabled = prevSsrf
    }
  })

  it('builds ecosystem-specific sparse checkout patterns with optional subpath', () => {
    expect(gitFetcherModule.getSparseCheckoutPatterns('node', 'apps/web')).toEqual([
      '/apps/web/package.json',
      '/apps/web/pnpm-lock.yaml',
      '/apps/web/package-lock.json',
      '/apps/web/yarn.lock',
      '/pnpm-lock.yaml',
      '/package-lock.json',
      '/yarn.lock',
    ])
    expect(gitFetcherModule.getSparseCheckoutPatterns('go', null)).toEqual(['/go.mod', '/go.sum'])
    expect(gitFetcherModule.getSparseCheckoutPatterns('php', 'backend/')).toEqual([
      '/backend/composer.json',
      '/backend/composer.lock',
    ])
  })

  it('blocks deleting a git credential referenced by targets with 409 naming the targets', async () => {
    const credRes = await request(app).post('/api/git-credentials').set(authed()).send({
      label: 'Shared Token',
      allowed_origin: 'github.com',
      token: 'ghp_shared_token',
    })
    expect(credRes.status).toBe(201)

    const targetRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Private Service',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/acme/private-service.git',
        git_credential_id: credRes.body.id,
      })
    expect(targetRes.status).toBe(201)

    const deleteRes = await request(app)
      .delete(`/api/git-credentials/${credRes.body.id}`)
      .set(authed())

    expect(deleteRes.status).toBe(409)
    expect(deleteRes.body.message).toContain('Private Service')

    // Once target is deleted, credential deletion succeeds
    await request(app).delete(`/api/dependencies/targets/${targetRes.body.id}`).set(authed())
    const deleteAfterRes = await request(app)
      .delete(`/api/git-credentials/${credRes.body.id}`)
      .set(authed())
    expect(deleteAfterRes.status).toBe(200)
  })

  it('scans git target with default HEAD and records commit_sha, then cleans up temp dir', async () => {
    const fixtureDir = createFixtureDir()
    const cleanup = vi.fn()
    const capturedRequests: GitSourceFetchRequest[] = []

    const gitFetcher: GitSourceFetcher = async (req) => {
      capturedRequests.push(req)
      return {
        directory: fixtureDir,
        commitSha: 'abc1234567890def',
        cleanup,
      }
    }

    const target = await targetsWriteModule.createTarget(
      projectId,
      {
        name: 'Default HEAD Repo',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/acme/default-head.git',
        schedule: 'manual',
      },
      { validateRepoUrlNotSSRF: async () => undefined },
    )

    const scan = await scannerModule.runDependencyScan(target.id, 'manual', {
      fetchImpl: createStubFetch(),
      gitFetcher,
      ssrfEnabled: false,
    })

    expect(scan.status).toBe('success')
    expect(scan.commit_sha).toBe('abc1234567890def')
    expect(scan.total_packages).toBe(1)
    expect(capturedRequests).toHaveLength(1)
    expect(capturedRequests[0]).toMatchObject({
      repoUrl: 'https://github.com/acme/default-head.git',
      branch: null,
      subpath: null,
      ecosystem: 'node',
      credentials: null,
    })
    expect(cleanup).toHaveBeenCalledTimes(1)

    const snapshot = targetsModule.getTargetSnapshot(target.id)
    expect(snapshot.latest_scan?.commit_sha).toBe('abc1234567890def')
    expect(snapshot.packages).toHaveLength(1)
  })

  it('passes explicit branch and decrypted PAT to gitFetcher, preserves last good snapshot on failure, and always cleans up', async () => {
    const fixtureDir = createFixtureDir()
    const cred = gitCredsModule.createGitCredential({
      label: 'Private Token',
      username: 'bot-user',
      allowed_origin: 'https://github.com',
      token: 'ghp_ultra_secret_value',
    })

    const target = await targetsWriteModule.createTarget(
      projectId,
      {
        name: 'Private Repo',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/acme/private.git',
        branch: 'main',
        subpath: 'packages/web',
        git_credential_id: cred.id,
        schedule: 'manual',
      },
      { validateRepoUrlNotSSRF: async () => undefined },
    )

    const firstCleanup = vi.fn()
    const captured: GitSourceFetchRequest[] = []

    const okScan = await scannerModule.runDependencyScan(target.id, 'manual', {
      fetchImpl: createStubFetch(),
      ssrfEnabled: false,
      gitFetcher: async (req) => {
        captured.push(req)
        return { directory: fixtureDir, commitSha: '1111111aaaaaaa', cleanup: firstCleanup }
      },
    })

    expect(okScan.status).toBe('success')
    expect(captured[0].branch).toBe('main')
    expect(captured[0].subpath).toBe('packages/web')
    expect(captured[0].credentials).toEqual({
      username: 'bot-user',
      allowedOrigin: 'https://github.com',
      token: 'ghp_ultra_secret_value',
    })
    expect(firstCleanup).toHaveBeenCalledTimes(1)

    // Second scan fails -> last good snapshot preserved, cleanup still runs
    const failCleanup = vi.fn()
    const failScan = await scannerModule.runDependencyScan(target.id, 'manual', {
      fetchImpl: createStubFetch(),
      ssrfEnabled: false,
      gitFetcher: async () => {
        return {
          directory: path.join(fixtureDir, 'missing-dir'),
          commitSha: '2222222bbbbbbb',
          cleanup: failCleanup,
        }
      },
    })

    expect(failScan.status).toBe('failed')
    expect(failCleanup).toHaveBeenCalledTimes(1)

    const snapshot = targetsModule.getTargetSnapshot(target.id)
    expect(snapshot.packages).toHaveLength(1)
    expect(snapshot.packages[0].name).toBe('express')
    expect(snapshot.latest_scan?.status).toBe('failed')
    expect(snapshot.target.last_scan_status).toBe('failed')
    expect(snapshot.target.latest_scan?.status).toBe('failed')
    expect(snapshot.target.latest_success_scan?.status).toBe('success')
    expect(snapshot.target.latest_success_scan?.total_packages).toBe(1)
    expect(snapshot.scans).toHaveLength(2)
  })

  it('rejects plaintext http://, unbound NULL legacy credentials, and origin mismatches on target attach', async () => {
    const ghCredRes = await request(app).post('/api/git-credentials').set(authed()).send({
      label: 'GitHub Only',
      allowed_origin: 'github.com',
      token: 'ghp_only_gh',
    })
    expect(ghCredRes.status).toBe(201)

    const httpTarget = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Plaintext HTTP Repo',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'http://github.com/acme/repo.git',
        git_credential_id: ghCredRes.body.id,
      })
    expect(httpTarget.status).toBe(400)
    expect(httpTarget.body.message).toMatch(/https/i)

    const mismatchTarget = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Wrong Host Repo',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://gitlab.com/acme/repo.git',
        git_credential_id: ghCredRes.body.id,
      })
    expect(mismatchTarget.status).toBe(400)
    expect(mismatchTarget.body.message).toMatch(/origin/i)

    const now = new Date().toISOString()
    const legacyInfo = dbModule.db
      .prepare(
        `INSERT INTO git_credentials (label, username, token_encrypted, allowed_origin, created_at, updated_at)
         VALUES ('Unbound Legacy', NULL, 'enc:legacy', NULL, ?, ?)`,
      )
      .run(now, now)
    const legacyId = Number(legacyInfo.lastInsertRowid)

    const legacyTarget = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Legacy Cred Repo',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/acme/repo.git',
        git_credential_id: legacyId,
      })
    expect(legacyTarget.status).toBe(400)
    expect(legacyTarget.body.message).toMatch(/allowed_origin/i)

    // Updating a valid target to a mismatched repo URL also fails with 400
    const valid = await targetsWriteModule.createTarget(
      projectId,
      {
        name: 'Valid GH Repo',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/acme/repo.git',
        git_credential_id: ghCredRes.body.id,
        schedule: 'manual',
      },
      { validateRepoUrlNotSSRF: async () => undefined },
    )
    const badUpdate = await request(app)
      .put(`/api/dependencies/targets/${valid.id}`)
      .set(authed())
      .send({ repo_url: 'https://evil.example/acme/repo.git' })
    expect(badUpdate.status).toBe(400)
    expect(badUpdate.body.message).toMatch(/origin/i)
  })

  it('rejects plaintext http://, unbound NULL credentials, and origin mismatches during scan and buildGitEnv', async () => {
    const { encrypt } = await import('../../utils/encryption.js')
    const now = new Date().toISOString()
    const encryptedTok = encrypt('ghp_never_leak', configModule.config.betterAuthSecret)
    const legacyCredId = Number(
      dbModule.db
        .prepare(
          `INSERT INTO git_credentials (label, username, token_encrypted, allowed_origin, created_at, updated_at)
           VALUES ('Scan Legacy', 'bot', ?, NULL, ?, ?)`,
        )
        .run(encryptedTok, now, now).lastInsertRowid,
    )
    const targetId = Number(
      dbModule.db
        .prepare(
          `INSERT INTO dependency_targets (project_id, name, source_type, ecosystem, repo_url, git_credential_id, schedule, created_at, updated_at)
           VALUES (?, 'Legacy Scan Target', 'git', 'node', 'https://github.com/acme/repo.git', ?, 'manual', ?, ?)`,
        )
        .run(projectId, legacyCredId, now, now).lastInsertRowid,
    )

    const gitFetcher = vi.fn<GitSourceFetcher>()
    const scan = await scannerModule.runDependencyScan(targetId, 'manual', {
      fetchImpl: createStubFetch(),
      gitFetcher,
      ssrfEnabled: false,
    })

    expect(scan.status).toBe('failed')
    expect(scan.error_message).toMatch(/allowed_origin/i)
    expect(gitFetcher).not.toHaveBeenCalled()

    // Direct buildGitEnv enforcement
    expect(() =>
      gitFetcherModule.buildGitEnv('http://github.com/acme/repo.git', {
        username: 'bot',
        allowedOrigin: 'https://github.com',
        token: 'ghp_secret',
      }),
    ).toThrow(/https/i)

    expect(() =>
      gitFetcherModule.buildGitEnv('https://github.com/acme/repo.git', {
        username: 'bot',
        allowedOrigin: null,
        token: 'ghp_secret',
      }),
    ).toThrow(/allowed_origin/i)

    expect(() =>
      gitFetcherModule.buildGitEnv('https://evil.example/acme/repo.git', {
        username: 'bot',
        allowedOrigin: 'https://github.com',
        token: 'ghp_secret',
      }),
    ).toThrow(/origin/i)

    const okEnv = gitFetcherModule.buildGitEnv('https://github.com/acme/repo.git', {
      username: 'bot',
      allowedOrigin: 'https://github.com',
      token: 'ghp_secret',
    })
    expect(okEnv.GIT_CONFIG_KEY_0).toBe('http.https://github.com.extraHeader')
  })
})
