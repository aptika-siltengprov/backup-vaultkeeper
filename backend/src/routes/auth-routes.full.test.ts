import { describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'
import { buildApp, withBypass } from '../test-utils/build-app.js'

describe('Auth routes — full mode', () => {
  let app: any

  beforeAll(async () => {
    app = await buildApp('full')
  })

  describe('GET /api/auth/config', () => {
    it("returns 200 with mode 'full'", async () => {
      const res = await request(app).get('/api/auth/config')
      expect(res.status).toBe(200)
      expect(res.body).toEqual({ mode: 'full' })
    })
  })

  describe('Public sign-up is blocked in full mode', () => {
    it('responds with 400 or 403 for POST /api/auth/ba/sign-up/email', async () => {
      const freshApp = await buildApp('full')
      const res = await request(freshApp).post('/api/auth/ba/sign-up/email').send({
        email: 'someone@mail.local',
        password: 'password123',
        name: 'Someone',
      })

      expect([400, 403]).toContain(res.status)
    })
  })

  describe('Programmatic/server-side sign-up still works', () => {
    it('can register a user programmatically using createUser', async () => {
      const userId = await withBypass(async () => {
        const { createUser } = await import('../services/auth-service.js')
        return createUser({
          email: `user-${Date.now()}@mail.local`,
          password: 'password123',
          name: 'Test Programmatic User',
          username: `user_${Date.now()}`,
        })
      })

      expect(userId).toEqual(expect.any(String))
    })
  })

  describe('Sign-in with email + password in full mode', () => {
    let testEmail: string

    beforeAll(async () => {
      const uniqueId = Date.now()
      testEmail = `test-email-${uniqueId}@mail.local`
      await withBypass(async () => {
        const { createUser } = await import('../services/auth-service.js')
        await createUser({ email: testEmail, password: 'password123', name: 'Test Email User' })
      })
    })

    it('can sign in with email and password', async () => {
      const freshApp = await buildApp('full')
      const res = await request(freshApp)
        .post('/api/auth/ba/sign-in/email')
        .send({ email: testEmail, password: 'password123' })
      expect(res.status).toBe(200)
      expect(res.body.user.email).toBe(testEmail)
    })
  })

  describe('Sign-in with username + password in full mode', () => {
    let testUsername: string

    beforeAll(async () => {
      const uniqueId = Date.now()
      testUsername = `testuser_${uniqueId}`
      await withBypass(async () => {
        const { createUser } = await import('../services/auth-service.js')
        await createUser({
          email: `test-username-${uniqueId}@mail.local`,
          password: 'password123',
          name: 'Test Username User',
          username: testUsername,
        })
      })
    })

    it('can sign in with username and password', async () => {
      const freshApp = await buildApp('full')
      const res = await request(freshApp)
        .post('/api/auth/ba/sign-in/username')
        .send({ username: testUsername, password: 'password123' })
      expect(res.status).toBe(200)
      expect(res.body.user.username).toBe(testUsername)
    })
  })
})
