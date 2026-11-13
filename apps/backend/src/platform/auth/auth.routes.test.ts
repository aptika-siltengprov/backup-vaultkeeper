import { describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp, queryUser, queryUserCount } from '../../test-utils/build-app.js'
import { seedOwner } from './auth-service.js'

describe('Auth routes — password mode', () => {
  let app: Express

  beforeAll(async () => {
    app = await buildApp('password')
    await seedOwner()
  })

  describe('GET /api/auth/config', () => {
    it('returns 200 with mode: password', async () => {
      const res = await request(app).get('/api/auth/config')
      expect(res.status).toBe(200)
      expect(res.body).toEqual({ mode: 'password' })
    })
  })

  describe('GET /api/auth/ba/ok', () => {
    it('responds successfully (Better Auth health check)', async () => {
      const res = await request(app).get('/api/auth/ba/ok')
      expect(res.status).toBe(200)
    })
  })

  describe('Owner auto-seeding', () => {
    it('owner account exists in database after seeding', async () => {
      const owner = queryUser('owner@mail.local')

      expect(owner).toBeDefined()
      expect(owner?.email).toBe('owner@mail.local')
      expect(owner?.name).toBe('Owner')
    })

    it('owner can sign in via Better Auth API', async () => {
      const res = await request(app)
        .post('/api/auth/ba/sign-in/email')
        .send({ email: 'owner@mail.local', password: 'test-owner-password' })

      expect(res.status).toBe(200)
      expect(res.body.user.email).toBe('owner@mail.local')
    })

    it('returns error for wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/ba/sign-in/email')
        .send({ email: 'owner@mail.local', password: 'wrong-password' })

      expect(res.status).not.toBe(200)
      expect(res.body).toHaveProperty('message')
    })

    it('re-seeding does not create a duplicate owner', async () => {
      await seedOwner()

      const count = queryUserCount('owner@mail.local')

      expect(count).toBe(1)
    })
  })
})
