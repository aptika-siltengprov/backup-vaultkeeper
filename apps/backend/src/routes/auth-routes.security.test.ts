import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { buildApp } from '../test-utils/build-app.js'

const ORIGINAL_MAX_REQUESTS = process.env.AUTH_RATE_LIMIT_MAX_REQUESTS
const ORIGINAL_WINDOW_MS = process.env.AUTH_RATE_LIMIT_WINDOW_MS

describe('Auth routes — security hardening', () => {
  describe('Sign-up blocking', () => {
    it('returns 403 for POST /api/auth/ba/sign-up/email in password mode', async () => {
      const app = await buildApp('password')
      const res = await request(app)
        .post('/api/auth/ba/sign-up/email')
        .send({ email: 'attacker@evil.com', password: 'password123', name: 'Attacker' })

      expect(res.status).toBe(403)
    })

    it('returns 403 for POST /api/auth/ba/sign-up/email in full mode', async () => {
      const app = await buildApp('full')
      const res = await request(app)
        .post('/api/auth/ba/sign-up/email')
        .send({ email: 'attacker@evil.com', password: 'password123', name: 'Attacker' })

      expect(res.status).toBe(403)
    })
  })

  describe('Server-side createUser (not HTTP)', () => {
    it('can register a user programmatically in password mode', async () => {
      const { createUser } = await import('../services/auth-service.js')
      const userId = await createUser({
        email: `programmatic-${Date.now()}@mail.local`,
        password: 'password123',
        name: 'Programmatic User',
      })

      expect(userId).toEqual(expect.any(String))
    })

    it('can register a user programmatically in full mode', async () => {
      const { createUser } = await import('../services/auth-service.js')
      const userId = await createUser({
        email: `programmatic-full-${Date.now()}@mail.local`,
        password: 'password123',
        name: 'Programmatic Full User',
      })

      expect(userId).toEqual(expect.any(String))
    })
  })

  describe('Auth rate limiting', () => {
    let app: any

    beforeAll(async () => {
      process.env.AUTH_RATE_LIMIT_MAX_REQUESTS = '3'
      process.env.AUTH_RATE_LIMIT_WINDOW_MS = '300000'

      app = await buildApp('password')
      const { seedOwner } = await import('../services/auth-service.js')
      await seedOwner()
    })

    afterAll(() => {
      if (ORIGINAL_MAX_REQUESTS) process.env.AUTH_RATE_LIMIT_MAX_REQUESTS = ORIGINAL_MAX_REQUESTS
      else delete process.env.AUTH_RATE_LIMIT_MAX_REQUESTS
      if (ORIGINAL_WINDOW_MS) process.env.AUTH_RATE_LIMIT_WINDOW_MS = ORIGINAL_WINDOW_MS
      else delete process.env.AUTH_RATE_LIMIT_WINDOW_MS
    })

    it('returns 429 after exceeding auth rate limit on sign-in', async () => {
      for (let i = 0; i < 3; i++) {
        const res = await request(app)
          .post('/api/auth/ba/sign-in/email')
          .send({ email: 'owner@mail.local', password: 'test-owner-password' })
        expect(res.status).toBe(200)
      }

      const res = await request(app)
        .post('/api/auth/ba/sign-in/email')
        .send({ email: 'owner@mail.local', password: 'test-owner-password' })
      expect(res.status).toBe(429)
    })

    it('non-auth API routes are unaffected by the auth rate limiter', async () => {
      for (let i = 0; i < 5; i++) {
        const res = await request(app).get('/api/auth/config')
        expect(res.status).toBe(200)
      }
    })
  })
})
