import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from './build-app.js'
import { db } from '../db.js'
import { createUser } from '../services/auth-service.js'

export async function setupAuthenticatedTaskApp(prefix: string): Promise<{
  app: Express
  sessionCookie: string
}> {
  const app = await buildApp('full')
  const email = `test-${prefix}-${Date.now()}@mail.local`
  await createUser({
    email,
    password: 'password123',
    name: `${prefix} Operator`,
  })

  const signInRes = await request(app)
    .post('/api/auth/ba/sign-in/email')
    .send({ email, password: 'password123' })

  const cookies = signInRes.headers['set-cookie']
  const sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  return { app, sessionCookie }
}

export function clearTaskManagerTables(): void {
  db.prepare('DELETE FROM subtasks').run()
  db.prepare('DELETE FROM task_label_assignments').run()
  db.prepare('DELETE FROM tasks').run()
  db.prepare('DELETE FROM milestones').run()
  db.prepare('DELETE FROM projects').run()
}
