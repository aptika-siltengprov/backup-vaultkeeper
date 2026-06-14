import { vi, describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'

vi.mock('../config/index.js', async (importOriginal) => {
  const { makeConfigOverride } = await import('../test-utils/build-app.js')
  return makeConfigOverride('full', await importOriginal())
})

describe('Auth routes — full mode', () => {
  let app: any

  beforeAll(async () => {
    const { buildApp } = await import('../test-utils/build-app.js')
    app = await buildApp()
  })

  describe('GET /api/auth/config', () => {
    it("returns 200 with mode 'full'", async () => {
      const res = await request(app).get('/api/auth/config')
      expect(res.status).toBe(200)
      expect(res.body).toEqual({ mode: 'full' })
    })
  })

  describe('Public sign-up is blocked in full mode', () => {
    it('responds with 400 or 403 for POST /api/auth/sign-up/email', async () => {
      const { buildApp } = await import('../test-utils/build-app.js')
      const freshApp = await buildApp()
      const res = await request(freshApp).post('/api/auth/sign-up/email').send({
        email: 'someone@mail.local',
        password: 'password123',
        name: 'Someone',
      })

      expect([400, 403]).toContain(res.status)
    })
  })

  describe('Programmatic/server-side sign-up still works', () => {
    it('can register a user programmatically using auth.api.signUpEmail', async () => {
      process.env.BYPASS_SIGNUP_LIMIT = 'true'
      vi.resetModules()
      const authModule = await import('../auth.js')
      const bypassedAuth = authModule.auth

      const email = `user-${Date.now()}@mail.local`
      const usernameVal = `user_${Date.now()}`
      const response = await bypassedAuth.api.signUpEmail({
        body: {
          email,
          password: 'password123',
          name: 'Test Programmatic User',
          username: usernameVal,
        },
      })

      expect(response.user).toBeDefined()
      expect(response.user.email).toBe(email)

      delete process.env.BYPASS_SIGNUP_LIMIT
    })
  })

  describe('Sign-in with email + password in full mode', () => {
    let testEmail: string

    beforeAll(async () => {
      const uniqueId = Date.now()
      process.env.BYPASS_SIGNUP_LIMIT = 'true'
      vi.resetModules()
      const authModule = await import('../auth.js')
      const bypassedAuth = authModule.auth
      testEmail = `test-email-${uniqueId}@mail.local`
      await bypassedAuth.api.signUpEmail({
        body: { email: testEmail, password: 'password123', name: 'Test Email User' },
      })
      delete process.env.BYPASS_SIGNUP_LIMIT
    })

    it('can sign in with email and password', async () => {
      const { buildApp } = await import('../test-utils/build-app.js')
      const freshApp = await buildApp()
      const res = await request(freshApp)
        .post('/api/auth/sign-in/email')
        .send({ email: testEmail, password: 'password123' })
      expect(res.status).toBe(200)
      expect(res.body.user.email).toBe(testEmail)
    })
  })

  describe('Sign-in with username + password in full mode', () => {
    let testUsername: string

    beforeAll(async () => {
      const uniqueId = Date.now()
      process.env.BYPASS_SIGNUP_LIMIT = 'true'
      vi.resetModules()
      const authModule = await import('../auth.js')
      const bypassedAuth = authModule.auth
      testUsername = `testuser_${uniqueId}`
      await bypassedAuth.api.signUpEmail({
        body: {
          email: `test-username-${uniqueId}@mail.local`,
          password: 'password123',
          name: 'Test Username User',
          username: testUsername,
        },
      })
      delete process.env.BYPASS_SIGNUP_LIMIT
    })

    it('can sign in with username and password', async () => {
      const { buildApp } = await import('../test-utils/build-app.js')
      const freshApp = await buildApp()
      const res = await request(freshApp)
        .post('/api/auth/sign-in/username')
        .send({ username: testUsername, password: 'password123' })
      expect(res.status).toBe(200)
      expect(res.body.user.username).toBe(testUsername)
    })
  })
})
