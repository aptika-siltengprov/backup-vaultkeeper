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
  let targetsWriteModule: typeof import('./dependency-targets.write.js')
  let gitCredsModule: typeof import('./git-credentials.store.js')
  let scannerModule: typeof import('./scanner.service.js')
  let projectId: number
  let allowedRoot: string
  let prevAllowedRoots: string[]

  beforeAll(async () => {
    app = await buildApp('full')
    dbModule = await import('../../db.js')
    configModule = await import('../../config/index.js')
    targetsWriteModule = await import('./dependency-targets.write.js')
    gitCredsModule = await import('./git-credentials.store.js')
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
    dbModule.db.prepare('DELETE FROM git_credentials').run()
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

  it('checks Project modifiability before running DNS/SSRF validation on createTarget and POST', async () => {
    const archivedAt = new Date().toISOString()
    dbModule.db
      .prepare('UPDATE projects SET archived_at = ? WHERE id = ?')
      .run(archivedAt, projectId)

    const ssrfValidator = vi.fn<(repoUrl: string) => Promise<void>>().mockResolvedValue(undefined)

    await expect(
      targetsWriteModule.createTarget(
        projectId,
        {
          name: 'Archived Git Target',
          source_type: 'git',
          ecosystem: 'node',
          repo_url: 'https://github.com/org/repo.git',
          schedule: 'daily',
        },
        { validateRepoUrlNotSSRF: ssrfValidator },
      ),
    ).rejects.toThrow(/archived/i)
    expect(ssrfValidator).not.toHaveBeenCalled()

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
  })

  it('checks Project modifiability and credential origin before DNS/SSRF validation on updateTarget', async () => {
    const ssrfValidator = vi.fn<(repoUrl: string) => Promise<void>>().mockResolvedValue(undefined)
    const cred = gitCredsModule.createGitCredential({
      label: 'GitHub Only',
      allowed_origin: 'https://github.com',
      token: 'ghp_test_origin_check',
    })

    const created = await targetsWriteModule.createTarget(
      projectId,
      {
        name: 'Git Target',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/org/repo.git',
        git_credential_id: cred.id,
        schedule: 'daily',
      },
      { validateRepoUrlNotSSRF: ssrfValidator },
    )
    ssrfValidator.mockClear()

    // Mismatched origin fails fast before SSRF check
    await expect(
      targetsWriteModule.updateTarget(
        created.id,
        { repo_url: 'https://gitlab.com/org/repo.git' },
        { validateRepoUrlNotSSRF: ssrfValidator },
      ),
    ).rejects.toThrow(/origin/i)
    expect(ssrfValidator).not.toHaveBeenCalled()

    // Archived project fails fast before SSRF check
    dbModule.db
      .prepare('UPDATE projects SET archived_at = ? WHERE id = ?')
      .run(new Date().toISOString(), projectId)

    await expect(
      targetsWriteModule.updateTarget(
        created.id,
        { repo_url: 'https://github.com/org/new-repo.git' },
        { validateRepoUrlNotSSRF: ssrfValidator },
      ),
    ).rejects.toThrow(/archived/i)
    expect(ssrfValidator).not.toHaveBeenCalled()
  })

  it('skips live DNS/SSRF validation on updateTarget when repo_url is unchanged and stays git', async () => {
    const ssrfValidator = vi.fn<(repoUrl: string) => Promise<void>>().mockResolvedValue(undefined)

    const created = await targetsWriteModule.createTarget(
      projectId,
      {
        name: 'Git Target',
        source_type: 'git',
        ecosystem: 'node',
        repo_url: 'https://github.com/org/repo.git',
        schedule: 'daily',
      },
      { validateRepoUrlNotSSRF: ssrfValidator },
    )
    expect(ssrfValidator).toHaveBeenCalledTimes(1)
    expect(ssrfValidator).toHaveBeenCalledWith('https://github.com/org/repo.git')
    ssrfValidator.mockClear()

    // Non-URL update skips DNS/SSRF check
    const paused = await targetsWriteModule.updateTarget(
      created.id,
      { schedule: 'manual', name: 'Paused Git Target' },
      { validateRepoUrlNotSSRF: ssrfValidator },
    )
    expect(paused.schedule).toBe('manual')
    expect(ssrfValidator).not.toHaveBeenCalled()

    // Same repo_url explicitly resent still skips DNS/SSRF check
    const sameUrl = await targetsWriteModule.updateTarget(
      created.id,
      { repo_url: 'https://github.com/org/repo.git', branch: 'main' },
      { validateRepoUrlNotSSRF: ssrfValidator },
    )
    expect(sameUrl.branch).toBe('main')
    expect(ssrfValidator).not.toHaveBeenCalled()

    // Changing repo_url triggers DNS/SSRF check
    const newUrl = await targetsWriteModule.updateTarget(
      created.id,
      { repo_url: 'https://github.com/org/other-repo.git' },
      { validateRepoUrlNotSSRF: ssrfValidator },
    )
    expect(newUrl.repo_url).toBe('https://github.com/org/other-repo.git')
    expect(ssrfValidator).toHaveBeenCalledTimes(1)
    expect(ssrfValidator).toHaveBeenCalledWith('https://github.com/org/other-repo.git')
  })

  it('runs DNS/SSRF validation when updateTarget switches source_type from local to git', async () => {
    const ssrfValidator = vi.fn<(repoUrl: string) => Promise<void>>().mockResolvedValue(undefined)

    const created = await targetsWriteModule.createTarget(
      projectId,
      {
        name: 'Local Target',
        source_type: 'local',
        ecosystem: 'node',
        local_path: path.join(allowedRoot, 'app'),
        schedule: 'daily',
      },
      { allowedRoots: [allowedRoot], validateRepoUrlNotSSRF: ssrfValidator },
    )
    expect(ssrfValidator).not.toHaveBeenCalled()

    const switched = await targetsWriteModule.updateTarget(
      created.id,
      {
        source_type: 'git',
        repo_url: 'https://github.com/org/migrated.git',
      },
      { allowedRoots: [allowedRoot], validateRepoUrlNotSSRF: ssrfValidator },
    )
    expect(switched.source_type).toBe('git')
    expect(ssrfValidator).toHaveBeenCalledTimes(1)
    expect(ssrfValidator).toHaveBeenCalledWith('https://github.com/org/migrated.git')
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
