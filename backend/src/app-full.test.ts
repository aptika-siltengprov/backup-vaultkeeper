import { vi, describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'

vi.mock('./config/index.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('./config/index.js')>()
  return {
    config: {
      ...original.config,
      authMode: 'full',
    },
  }
})

describe('Express app in full mode (AUTH_MODE=full)', () => {
  let app: any

  beforeAll(async () => {
    // Reset module registry to force app.ts and auth.ts to re-evaluate with the mocked config
    vi.resetModules()
    const appModule = await import('./app.js')
    app = appModule.app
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
      const res = await request(app).post('/api/auth/sign-up/email').send({
        email: 'someone@mail.local',
        password: 'password123',
        name: 'Someone',
      })

      // Better-Auth returns 400 (Bad Request) when sign up is disabled
      expect([400, 403]).toContain(res.status)
    })
  })

  describe('Programmatic/server-side sign-up still works', () => {
    it('can register a user programmatically using auth.api.signUpEmail', async () => {
      // Set bypass to allow programmatic creation in the test process
      process.env.BYPASS_SIGNUP_LIMIT = 'true'
      vi.resetModules()
      const authModule = await import('./auth.js')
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

      // Clean up environment variable
      delete process.env.BYPASS_SIGNUP_LIMIT
    })
  })

  describe('Sign-in with email + password in full mode', () => {
    let testEmail: string

    beforeAll(async () => {
      const uniqueId = Date.now()
      process.env.BYPASS_SIGNUP_LIMIT = 'true'
      vi.resetModules()
      const authModule = await import('./auth.js')
      const bypassedAuth = authModule.auth
      testEmail = `test-email-${uniqueId}@mail.local`
      await bypassedAuth.api.signUpEmail({
        body: { email: testEmail, password: 'password123', name: 'Test Email User' },
      })
      delete process.env.BYPASS_SIGNUP_LIMIT
    })

    it('can sign in with email and password', async () => {
      vi.resetModules()
      const appModule = await import('./app.js')
      const res = await request(appModule.app)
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
      const authModule = await import('./auth.js')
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
      vi.resetModules()
      const appModule = await import('./app.js')
      const res = await request(appModule.app)
        .post('/api/auth/sign-in/username')
        .send({ username: testUsername, password: 'password123' })
      expect(res.status).toBe(200)
      expect(res.body.user.username).toBe(testUsername)
    })
  })
})
