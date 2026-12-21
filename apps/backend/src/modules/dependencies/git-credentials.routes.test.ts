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
    dbModule.db.prepare('DELETE FROM git_credentials').run()
  })

  function authed() {
    return {
      Cookie: sessionCookie,
      Origin: 'http://localhost:5173',
    }
  }

  describe('Auth guard', () => {
    it('returns 401 for all /api/dependencies/git-credentials endpoints when unauthenticated', async () => {
      expect((await request(app).get('/api/dependencies/git-credentials')).status).toBe(401)
      expect((await request(app).get('/api/dependencies/git-credentials/1')).status).toBe(401)
      expect(
        (
          await request(app)
            .post('/api/dependencies/git-credentials')
            .send({ label: 'GitHub PAT', token: 'ghp_secret123456' })
        ).status,
      ).toBe(401)
      expect(
        (await request(app).put('/api/dependencies/git-credentials/1').send({ label: 'Updated' }))
          .status,
      ).toBe(401)
      expect((await request(app).delete('/api/dependencies/git-credentials/1')).status).toBe(401)
    })
  })

  describe('CRUD, encryption at rest, and Secret Masking', () => {
    it('creates a credential with encrypted token at rest and returns masked response', async () => {
      const plaintextToken = 'ghp_super_secret_token_abc123'

      const createRes = await request(app)
        .post('/api/dependencies/git-credentials')
        .set(authed())
        .send({
          label: 'GitHub Personal',
          username: 'octocat',
          token: plaintextToken,
        })

      expect(createRes.status).toBe(201)
      expect(createRes.body).toMatchObject({
        label: 'GitHub Personal',
        username: 'octocat',
        has_token: true,
        token_masked: '••••••••',
      })
      expect(createRes.body).not.toHaveProperty('token')
      expect(createRes.body).not.toHaveProperty('token_encrypted')
      expect(JSON.stringify(createRes.body)).not.toContain(plaintextToken)

      const row = dbModule.db
        .prepare('SELECT id, label, username, token_encrypted FROM git_credentials WHERE id = ?')
        .get(createRes.body.id) as {
        id: number
        label: string
        username: string | null
        token_encrypted: string
      }

      expect(row).toBeDefined()
      expect(row.token_encrypted).not.toBe(plaintextToken)
      expect(isEncrypted(row.token_encrypted)).toBe(true)
      expect(decrypt(row.token_encrypted, config.betterAuthSecret)).toBe(plaintextToken)

      const listRes = await request(app).get('/api/dependencies/git-credentials').set(authed())

      expect(listRes.status).toBe(200)
      expect(listRes.body).toHaveLength(1)
      expect(listRes.body[0]).toMatchObject({
        id: createRes.body.id,
        label: 'GitHub Personal',
        username: 'octocat',
        has_token: true,
        token_masked: '••••••••',
      })
      expect(JSON.stringify(listRes.body)).not.toContain(plaintextToken)
      expect(listRes.body[0]).not.toHaveProperty('token_encrypted')
    })

    it('creates a credential without username and returns null username', async () => {
      const res = await request(app).post('/api/dependencies/git-credentials').set(authed()).send({
        label: 'GitLab Token',
        token: 'glpat-xyz789',
      })

      expect(res.status).toBe(201)
      expect(res.body.username).toBeNull()
      expect(res.body.token_masked).toBe('••••••••')
    })

    it('updates label and username without overwriting the existing encrypted token', async () => {
      const originalToken = 'ghp_keep_me_original'
      const createRes = await request(app)
        .post('/api/dependencies/git-credentials')
        .set(authed())
        .send({
          label: 'Forgejo Work',
          username: 'alice',
          token: originalToken,
        })
      const id = createRes.body.id as number

      const updateRes = await request(app)
        .put(`/api/dependencies/git-credentials/${id}`)
        .set(authed())
        .send({
          label: 'Forgejo Primary',
          username: 'alice-work',
        })

      expect(updateRes.status).toBe(200)
      expect(updateRes.body).toMatchObject({
        id,
        label: 'Forgejo Primary',
        username: 'alice-work',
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

      const createRes = await request(app)
        .post('/api/dependencies/git-credentials')
        .set(authed())
        .send({ label: 'Bitbucket PAT', token: initialToken })
      const id = createRes.body.id as number

      const maskedUpdateRes = await request(app)
        .put(`/api/dependencies/git-credentials/${id}`)
        .set(authed())
        .send({ label: 'Bitbucket PAT', token: '••••••••' })
      expect(maskedUpdateRes.status).toBe(200)

      let row = dbModule.db
        .prepare('SELECT token_encrypted FROM git_credentials WHERE id = ?')
        .get(id) as { token_encrypted: string }
      expect(decrypt(row.token_encrypted, config.betterAuthSecret)).toBe(initialToken)

      const rotateRes = await request(app)
        .put(`/api/dependencies/git-credentials/${id}`)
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
      const createRes = await request(app)
        .post('/api/dependencies/git-credentials')
        .set(authed())
        .send({ label: 'Temp Token', token: 'ghp_temp' })
      const id = createRes.body.id as number

      const deleteRes = await request(app)
        .delete(`/api/dependencies/git-credentials/${id}`)
        .set(authed())
      expect(deleteRes.status).toBe(200)

      const getRes = await request(app).get(`/api/dependencies/git-credentials/${id}`).set(authed())
      expect(getRes.status).toBe(404)

      const deleteAgain = await request(app)
        .delete(`/api/dependencies/git-credentials/${id}`)
        .set(authed())
      expect(deleteAgain.status).toBe(404)
    })
  })

  describe('Validation & uniqueness', () => {
    it('rejects duplicate labels on create and update with 409', async () => {
      const first = await request(app)
        .post('/api/dependencies/git-credentials')
        .set(authed())
        .send({ label: 'Shared GitHub', token: 'ghp_one' })
      expect(first.status).toBe(201)

      const duplicate = await request(app)
        .post('/api/dependencies/git-credentials')
        .set(authed())
        .send({ label: 'Shared GitHub', token: 'ghp_two' })
      expect(duplicate.status).toBe(409)

      const second = await request(app)
        .post('/api/dependencies/git-credentials')
        .set(authed())
        .send({ label: 'Other GitHub', token: 'ghp_two' })
      expect(second.status).toBe(201)

      const renameConflict = await request(app)
        .put(`/api/dependencies/git-credentials/${second.body.id}`)
        .set(authed())
        .send({ label: 'Shared GitHub' })
      expect(renameConflict.status).toBe(409)
    })

    it('rejects invalid payloads with 400', async () => {
      const emptyLabel = await request(app)
        .post('/api/dependencies/git-credentials')
        .set(authed())
        .send({ label: '   ', token: 'ghp_abc' })
      expect(emptyLabel.status).toBe(400)

      const emptyToken = await request(app)
        .post('/api/dependencies/git-credentials')
        .set(authed())
        .send({ label: 'Valid Label', token: '' })
      expect(emptyToken.status).toBe(400)

      const emptyUpdate = await request(app)
        .put('/api/dependencies/git-credentials/1')
        .set(authed())
        .send({})
      expect(emptyUpdate.status).toBe(400)
    })
  })
})
