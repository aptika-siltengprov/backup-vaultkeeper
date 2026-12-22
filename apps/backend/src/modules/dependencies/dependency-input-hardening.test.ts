import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest'
import request from 'supertest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Express } from 'express'
import { buildApp } from '../../test-utils/build-app.js'
import { parseAbsolutePathListEnv } from '../../config/index.js'
import { parsePackageJson } from './node-manifest-parser.js'
import { parseComposerJson, parseComposerLock } from './php-manifest-parser.js'

describe('Dependency Target input validation, DNS ordering & error sanitization', () => {
  let app: Express
  let sessionCookie: string
  let dbModule: typeof import('../../db.js')
  let configModule: typeof import('../../config/index.js')
  let gitFetcherModule: typeof import('./git-source-fetcher.js')
  let scannerModule: typeof import('./scanner.service.js')
  let projectId: number
  let allowedRoot: string
  let prevAllowedRoots: string[]

  beforeAll(async () => {
    app = await buildApp('full')
    dbModule = await import('../../db.js')
    configModule = await import('../../config/index.js')
    gitFetcherModule = await import('./git-source-fetcher.js')
    scannerModule = await import('./scanner.service.js')

    const testEmail = `dep-input-hardening-${Date.now()}@mail.local`
    const { createUser } = await import('../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Input Hardening User',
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
    dbModule.db.prepare('DELETE FROM projects').run()

    allowedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-dep-input-'))
    prevAllowedRoots = configModule.config.dependencyLocalRoots
    configModule.config.dependencyLocalRoots = [allowedRoot]

    const now = new Date().toISOString()
    const info = dbModule.db
      .prepare(
        `INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, created_at, updated_at)
         VALUES ('Hardening Project', 'HRD', '🔒', '', 0, ?, ?)`,
      )
      .run(now, now)
    projectId = Number(info.lastInsertRowid)
  })

  afterEach(() => {
    configModule.config.dependencyLocalRoots = prevAllowedRoots
    fs.rmSync(allowedRoot, { recursive: true, force: true })
  })

  function authed() {
    return {
      Cookie: sessionCookie,
      Origin: 'http://localhost:5173',
    }
  }

  it('validates DEPENDENCY_LOCAL_ROOTS entries as absolute paths', () => {
    expect(parseAbsolutePathListEnv('')).toEqual([])
    expect(parseAbsolutePathListEnv('/srv/repos, /mnt/apps')).toEqual(['/srv/repos', '/mnt/apps'])
    expect(() => parseAbsolutePathListEnv('relative/path')).toThrow(/absolute/i)
    expect(() => parseAbsolutePathListEnv('/srv/repos, ./local')).toThrow(/absolute/i)
  })

  it('rejects control chars in repo_url and subpath, NUL in local_path, and invalid branch on POST', async () => {
    const ctrlUrlRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Ctrl URL',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/org/repo\n.git',
      })
    expect(ctrlUrlRes.status).toBe(400)

    const ctrlSubpathRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Ctrl Subpath',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/org/repo.git',
        subpath: 'packages/\x07web',
      })
    expect(ctrlSubpathRes.status).toBe(400)

    const nulLocalRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'NUL Local',
        source_type: 'local',
        ecosystem: 'node',
        local_path: path.join(allowedRoot, 'app\0evil'),
      })
    expect(nulLocalRes.status).toBe(400)

    const badBranchRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Bad Branch',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/org/repo.git',
        branch: '--upload-pack=evil',
      })
    expect(badBranchRes.status).toBe(400)
  })

  it('checks Project modifiability before running DNS/SSRF validation on POST', async () => {
    const archivedAt = new Date().toISOString()
    dbModule.db
      .prepare('UPDATE projects SET archived_at = ? WHERE id = ?')
      .run(archivedAt, projectId)

    const ssrfSpy = vi.spyOn(gitFetcherModule, 'validateGitRepoUrlNotSSRF')

    const res = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Archived Git Target',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/org/repo.git',
      })

    expect(res.status).toBe(400)
    expect(res.body.message).toMatch(/archived/i)
    expect(ssrfSpy).not.toHaveBeenCalled()
  })

  it('skips live DNS/SSRF validation on PUT when repo_url is unchanged and stays git', async () => {
    const ssrfSpy = vi
      .spyOn(gitFetcherModule, 'validateGitRepoUrlNotSSRF')
      .mockResolvedValue(undefined)

    const createRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Git Target',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/org/repo.git',
        schedule: 'daily',
      })
    expect(createRes.status).toBe(201)
    expect(ssrfSpy).toHaveBeenCalledTimes(1)
    ssrfSpy.mockClear()

    // Non-URL update skips DNS/SSRF check
    const pauseRes = await request(app)
      .put(`/api/dependencies/targets/${createRes.body.id}`)
      .set(authed())
      .send({ schedule: 'manual', name: 'Paused Git Target' })
    expect(pauseRes.status).toBe(200)
    expect(ssrfSpy).not.toHaveBeenCalled()

    // Same repo_url explicitly resent still skips DNS/SSRF check
    const sameUrlRes = await request(app)
      .put(`/api/dependencies/targets/${createRes.body.id}`)
      .set(authed())
      .send({ repo_url: 'https://github.com/org/repo.git', branch: 'main' })
    expect(sameUrlRes.status).toBe(200)
    expect(ssrfSpy).not.toHaveBeenCalled()

    // Changing repo_url triggers DNS/SSRF check
    const newUrlRes = await request(app)
      .put(`/api/dependencies/targets/${createRes.body.id}`)
      .set(authed())
      .send({ repo_url: 'https://github.com/org/other-repo.git' })
    expect(newUrlRes.status).toBe(200)
    expect(ssrfSpy).toHaveBeenCalledTimes(1)
  })

  it('runs DNS/SSRF validation when PUT switches source_type from local to git', async () => {
    const ssrfSpy = vi
      .spyOn(gitFetcherModule, 'validateGitRepoUrlNotSSRF')
      .mockResolvedValue(undefined)

    const createRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Local Target',
        source_type: 'local',
        ecosystem: 'node',
        local_path: path.join(allowedRoot, 'app'),
      })
    expect(createRes.status).toBe(201)
    ssrfSpy.mockClear()

    const switchRes = await request(app)
      .put(`/api/dependencies/targets/${createRes.body.id}`)
      .set(authed())
      .send({
        source_type: 'git',
        repo_url: 'https://github.com/org/migrated.git',
      })
    expect(switchRes.status).toBe(200)
    expect(ssrfSpy).toHaveBeenCalledTimes(1)
  })

  it('sanitizes malformed JSON parse errors without leaking file snippets', () => {
    const secretSnippet = 'LEAKED_SECRET_TOKEN_XYZ'
    expect(() => parsePackageJson(`{ "${secretSnippet}": `)).toThrow(
      'Invalid package.json: failed to parse JSON',
    )
    expect(() => parseComposerJson(`{ "${secretSnippet}": `)).toThrow(
      'Invalid composer.json: failed to parse JSON',
    )
    expect(() => parseComposerLock(`{ "${secretSnippet}": `)).toThrow(
      'Invalid composer.lock: failed to parse JSON',
    )
  })

  it('sanitizes missing-manifest errors without leaking container realpaths', async () => {
    const emptyDir = path.join(allowedRoot, 'empty-app')
    fs.mkdirSync(emptyDir, { recursive: true })

    const createRes = await request(app)
      .post(`/api/dependencies/projects/${projectId}/targets`)
      .set(authed())
      .send({
        name: 'Empty Node',
        source_type: 'local',
        ecosystem: 'node',
        local_path: emptyDir,
      })
    expect(createRes.status).toBe(201)

    const scan = await scannerModule.runDependencyScan(createRes.body.id, 'manual', {
      allowedRoots: [allowedRoot],
    })
    expect(scan.status).toBe('failed')
    expect(scan.error_message).toBe('package.json not found in target directory')
    expect(scan.error_message).not.toContain(allowedRoot)
  })
})
