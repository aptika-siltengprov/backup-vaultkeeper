import { describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../test-utils/build-app.js'
import { createUser } from './auth-service.js'

describe('GET /api/users', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `test-${Date.now()}@mail.local`

    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Test User',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : (cookies ?? '')
  })

  it('returns 401 when not authenticated', async () => {
    const res = await request(app).get('/api/users')

    expect(res.status).toBe(401)
  })

  it('returns 200 with user array when authenticated', async () => {
    const res = await request(app).get('/api/users').set('Cookie', sessionCookie)

    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body.length).toBeGreaterThanOrEqual(1)

    const user = res.body[0]
    expect(user).toHaveProperty('id')
    expect(user).toHaveProperty('name')
    expect(user).toHaveProperty('email')
    expect(user).toHaveProperty('username')
    expect(user).toHaveProperty('image')
    expect(user).toHaveProperty('emailVerified')
    expect(typeof user.emailVerified).toBe('boolean')
    expect(user).toHaveProperty('createdAt')
    expect(user).toHaveProperty('updatedAt')
  })

  it('does not affect existing public routes', async () => {
    const healthRes = await request(app).get('/api/health')
    expect(healthRes.status).toBe(200)
    expect(healthRes.body.status).toBe('ok')

    const configRes = await request(app).get('/api/auth/config')
    expect(configRes.status).toBe(200)
  })
})
