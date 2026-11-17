import type { Express } from 'express'
import request from 'supertest'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'
import { createUser } from '../platform/index.js'

export interface TestAuthContext {
  app: Express
  sessionCookie: string
}

export async function setupStorageTargetsTestAuth(): Promise<TestAuthContext> {
  const app = (await buildApp('full')) as unknown as Express

  const testEmail = `test-api-${Date.now()}@mail.local`
  await createUser({
    email: testEmail,
    password: 'password123',
    name: 'API User',
  })

  const signInRes = await request(app)
    .post('/api/auth/ba/sign-in/email')
    .send({ email: testEmail, password: 'password123' })

  const cookies = signInRes.headers['set-cookie']
  const sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies

  return { app, sessionCookie }
}

export function resetStorageTargetsDb(): void {
  db.prepare('DELETE FROM projects').run()
  db.prepare('DELETE FROM storage_targets').run()
}
