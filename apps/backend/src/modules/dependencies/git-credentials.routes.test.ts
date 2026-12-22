import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../test-utils/build-app.js'
import { decrypt, isEncrypted } from '../../utils/encryption.js'
import { config } from '../../config/index.js'

describe('Git Credentials API Endpoints (HTTP + SQLite seam)', () => {
  let app: Express
  let sessionCookie: string
  let dbModule: typeof import('../../db.js')

  beforeAll(async () => {
    app = await buildApp('full')
    dbModule = await import('../../db.js')

    const testEmail = `git-creds-test-${Date.now()}@mail.local`
    const { createUser } = await import('../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Git Creds User',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    dbModule.db.prepare('DELETE FROM dependency_targets').run()
    dbModule.db.prepare('DELETE FROM git_credentials').run()
    dbModule.db.prepare('DELETE FROM projects').run()
  })

  function createProject(key = 'GCT'): number {
    const now = new Date().toISOString()
    const info = dbModule.db
      .prepare(
        `INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, created_at, updated_at)
         VALUES (?, ?, '🔑', '', 0, ?, ?)`,
      )
      .run(`Project ${key}`, key, now, now)
    return Number(info.lastInsertRowid)
  }

  function insertLinkedTarget(
    projectId: number,
    credentialId: number,
    name: string,
    repoUrl: string,
  ) {
    const now = new Date().toISOString()
    dbModule.db
      .prepare(
        `INSERT INTO dependency_targets (project_id, name, source_type, ecosystem, repo_url, git_credential_id, schedule, created_at, updated_at)
         VALUES (?, ?, 'git', 'node', ?, ?, 'manual', ?, ?)`,
      )
      .run(projectId, name, repoUrl, credentialId, now, now)
  }

  function authed() {
    return {
      Cookie: sessionCookie,
      Origin: 'http://localhost:5173',
    }
  }

  describe('Auth guard', () => {
    it('returns 401 for all /api/git-credentials endpoints when unauthenticated', async () => {
      expect((await request(app).get('/api/git-credentials')).status).toBe(401)
      expect((await request(app).get('/api/git-credentials/1')).status).toBe(401)
      expect(
        (
          await request(app).post('/api/git-credentials').send({
            label: 'GitHub PAT',
            allowed_origin: 'https://github.com',
            token: 'ghp_secret123456',
          })
        ).status,
      ).toBe(401)
      expect(
        (await request(app).put('/api/git-credentials/1').send({ label: 'Updated' })).status,
      ).toBe(401)
      expect((await request(app).delete('/api/git-credentials/1')).status).toBe(401)
    })
  })

  describe('CRUD, encryption at rest, and Secret Masking', () => {
    it('creates a credential with encrypted token at rest and returns masked response', async () => {
      const plaintextToken = 'ghp_super_secret_token_abc123'

      const createRes = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'GitHub Personal',
        username: 'octocat',
        allowed_origin: 'github.com',
        token: plaintextToken,
      })

      expect(createRes.status).toBe(201)
      expect(createRes.body).toMatchObject({
        label: 'GitHub Personal',
        username: 'octocat',
        allowed_origin: 'https://github.com',
        has_token: true,
        token_masked: '••••••••',
      })
      expect(createRes.body).not.toHaveProperty('token')
      expect(createRes.body).not.toHaveProperty('token_encrypted')
      expect(JSON.stringify(createRes.body)).not.toContain(plaintextToken)

      const row = dbModule.db
        .prepare(
          'SELECT id, label, username, allowed_origin, token_encrypted FROM git_credentials WHERE id = ?',
        )
        .get(createRes.body.id) as {
        id: number
        label: string
        username: string | null
        allowed_origin: string | null
        token_encrypted: string
      }

      expect(row).toBeDefined()
      expect(row.allowed_origin).toBe('https://github.com')
      expect(row.token_encrypted).not.toBe(plaintextToken)
      expect(isEncrypted(row.token_encrypted)).toBe(true)
      expect(decrypt(row.token_encrypted, config.betterAuthSecret)).toBe(plaintextToken)

      const listRes = await request(app).get('/api/git-credentials').set(authed())

      expect(listRes.status).toBe(200)
      expect(listRes.body).toHaveLength(1)
      expect(listRes.body[0]).toMatchObject({
        id: createRes.body.id,
        label: 'GitHub Personal',
        username: 'octocat',
        allowed_origin: 'https://github.com',
        has_token: true,
        token_masked: '••••••••',
      })
      expect(JSON.stringify(listRes.body)).not.toContain(plaintextToken)
      expect(listRes.body[0]).not.toHaveProperty('token_encrypted')
    })

    it('creates a credential without username and returns null username', async () => {
      const res = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'GitLab Token',
        allowed_origin: 'https://gitlab.com',
        token: 'glpat-xyz789',
      })

      expect(res.status).toBe(201)
      expect(res.body.username).toBeNull()
      expect(res.body.allowed_origin).toBe('https://gitlab.com')
      expect(res.body.token_masked).toBe('••••••••')
    })

    it('updates label and username without overwriting the existing encrypted token', async () => {
      const originalToken = 'ghp_keep_me_original'
      const createRes = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'Forgejo Work',
        username: 'alice',
        allowed_origin: 'git.internal:8443',
        token: originalToken,
      })
      const id = createRes.body.id as number

      const updateRes = await request(app).put(`/api/git-credentials/${id}`).set(authed()).send({
        label: 'Forgejo Primary',
        username: 'alice-work',
      })

      expect(updateRes.status).toBe(200)
      expect(updateRes.body).toMatchObject({
        id,
        label: 'Forgejo Primary',
        username: 'alice-work',
        allowed_origin: 'https://git.internal:8443',
        has_token: true,
        token_masked: '••••••••',
      })

      const row = dbModule.db
        .prepare('SELECT token_encrypted FROM git_credentials WHERE id = ?')
        .get(id) as { token_encrypted: string }
      expect(decrypt(row.token_encrypted, config.betterAuthSecret)).toBe(originalToken)
    })

    it('rotates the token and ignores masked placeholder during update', async () => {
      const initialToken = 'ghp_initial_token'
      const rotatedToken = 'ghp_rotated_token_new'

      const createRes = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'Bitbucket PAT',
        allowed_origin: 'bitbucket.org',
        token: initialToken,
      })
      const id = createRes.body.id as number

      const maskedUpdateRes = await request(app)
        .put(`/api/git-credentials/${id}`)
        .set(authed())
        .send({ label: 'Bitbucket PAT', token: '••••••••' })
      expect(maskedUpdateRes.status).toBe(200)

      let row = dbModule.db
        .prepare('SELECT token_encrypted FROM git_credentials WHERE id = ?')
        .get(id) as { token_encrypted: string }
      expect(decrypt(row.token_encrypted, config.betterAuthSecret)).toBe(initialToken)

      const rotateRes = await request(app)
        .put(`/api/git-credentials/${id}`)
        .set(authed())
        .send({ token: rotatedToken })
      expect(rotateRes.status).toBe(200)
      expect(JSON.stringify(rotateRes.body)).not.toContain(rotatedToken)
      expect(rotateRes.body.token_masked).toBe('••••••••')

      row = dbModule.db
        .prepare('SELECT token_encrypted FROM git_credentials WHERE id = ?')
        .get(id) as { token_encrypted: string }
      expect(isEncrypted(row.token_encrypted)).toBe(true)
      expect(decrypt(row.token_encrypted, config.betterAuthSecret)).toBe(rotatedToken)
    })

    it('deletes an existing credential and returns 404 on subsequent fetch/delete', async () => {
      const createRes = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'Temp Token',
        allowed_origin: 'github.com',
        token: 'ghp_temp',
      })
      const id = createRes.body.id as number

      const deleteRes = await request(app).delete(`/api/git-credentials/${id}`).set(authed())
      expect(deleteRes.status).toBe(200)

      const getRes = await request(app).get(`/api/git-credentials/${id}`).set(authed())
      expect(getRes.status).toBe(404)

      const deleteAgain = await request(app).delete(`/api/git-credentials/${id}`).set(authed())
      expect(deleteAgain.status).toBe(404)
    })
  })

  describe('Validation & uniqueness', () => {
    it('rejects duplicate labels on create and update with 409', async () => {
      const first = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'Shared GitHub',
        allowed_origin: 'github.com',
        token: 'ghp_one',
      })
      expect(first.status).toBe(201)

      const duplicate = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'Shared GitHub',
        allowed_origin: 'github.com',
        token: 'ghp_two',
      })
      expect(duplicate.status).toBe(409)

      const second = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'Other GitHub',
        allowed_origin: 'github.com',
        token: 'ghp_two',
      })
      expect(second.status).toBe(201)

      const renameConflict = await request(app)
        .put(`/api/git-credentials/${second.body.id}`)
        .set(authed())
        .send({ label: 'Shared GitHub' })
      expect(renameConflict.status).toBe(409)
    })

    it('rejects invalid payloads with 400', async () => {
      const emptyLabel = await request(app).post('/api/git-credentials').set(authed()).send({
        label: '   ',
        allowed_origin: 'github.com',
        token: 'ghp_abc',
      })
      expect(emptyLabel.status).toBe(400)

      const emptyToken = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'Valid Label',
        allowed_origin: 'github.com',
        token: '',
      })
      expect(emptyToken.status).toBe(400)

      const missingOrigin = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'Missing Origin',
        token: 'ghp_abc',
      })
      expect(missingOrigin.status).toBe(400)

      const emptyUpdate = await request(app).put('/api/git-credentials/1').set(authed()).send({})
      expect(emptyUpdate.status).toBe(400)
    })

    it('normalizes bare hostnames and rejects non-https, paths, embedded credentials, and control chars', async () => {
      const bareHost = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'Internal Git',
        allowed_origin: 'GIT.INTERNAL:8443',
        token: 'tok_internal',
      })
      expect(bareHost.status).toBe(201)
      expect(bareHost.body.allowed_origin).toBe('https://git.internal:8443')

      const defaultPort = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'GitHub Upper',
        allowed_origin: 'HTTPS://GITHUB.COM:443/',
        token: 'tok_gh',
      })
      expect(defaultPort.status).toBe(201)
      expect(defaultPort.body.allowed_origin).toBe('https://github.com')

      const invalidOrigins = [
        'http://github.com',
        'ftp://github.com',
        'github.com/org/repo',
        'https://github.com/org',
        'https://github.com?foo=bar',
        'https://github.com#frag',
        'user:pass@github.com',
        'https://user:pass@github.com',
        'github.com\n',
        'github.com\u0000',
        '   ',
      ]

      for (const badOrigin of invalidOrigins) {
        const res = await request(app)
          .post('/api/git-credentials')
          .set(authed())
          .send({
            label: `Bad ${Math.random()}`,
            allowed_origin: badOrigin,
            token: 'tok_bad',
          })
        expect(res.status, `expected 400 for allowed_origin=${JSON.stringify(badOrigin)}`).toBe(400)
      }
    })

    it('returns 409 reporting mismatch count when changing allowed_origin with linked targets', async () => {
      const projectId = createProject('ORI')
      const credRes = await request(app).post('/api/git-credentials').set(authed()).send({
        label: 'Scoped GitHub',
        allowed_origin: 'https://github.com',
        token: 'tok_scoped',
      })
      expect(credRes.status).toBe(201)
      const credId = credRes.body.id as number

      insertLinkedTarget(projectId, credId, 'Repo A', 'https://github.com/acme/a.git')
      insertLinkedTarget(projectId, credId, 'Repo B', 'https://github.com/acme/b.git')

      const conflictRes = await request(app)
        .put(`/api/git-credentials/${credId}`)
        .set(authed())
        .send({ allowed_origin: 'gitlab.com' })

      expect(conflictRes.status).toBe(409)
      expect(conflictRes.body.message).toMatch(/2/)
      expect(conflictRes.body.message).toMatch(/target/i)

      // Same origin normalized is allowed
      const sameRes = await request(app)
        .put(`/api/git-credentials/${credId}`)
        .set(authed())
        .send({ allowed_origin: 'GITHUB.COM:443' })
      expect(sameRes.status).toBe(200)
      expect(sameRes.body.allowed_origin).toBe('https://github.com')
    })

    it('requires allowed_origin when updating a legacy credential whose allowed_origin is NULL', async () => {
      const now = new Date().toISOString()
      const info = dbModule.db
        .prepare(
          `INSERT INTO git_credentials (label, username, token_encrypted, allowed_origin, created_at, updated_at)
           VALUES ('Legacy Cred', NULL, 'enc:tok', NULL, ?, ?)`,
        )
        .run(now, now)
      const legacyId = Number(info.lastInsertRowid)

      const missingRes = await request(app)
        .put(`/api/git-credentials/${legacyId}`)
        .set(authed())
        .send({ label: 'Legacy Renamed' })
      expect(missingRes.status).toBe(400)
      expect(missingRes.body.message).toMatch(/allowed_origin/i)

      const fixedRes = await request(app)
        .put(`/api/git-credentials/${legacyId}`)
        .set(authed())
        .send({ label: 'Legacy Renamed', allowed_origin: 'github.com' })
      expect(fixedRes.status).toBe(200)
      expect(fixedRes.body.allowed_origin).toBe('https://github.com')
    })
  })
})
