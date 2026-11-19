import { beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { setupAuthenticatedTaskApp } from '../../test-utils/task-manager-helpers.js'

let app: Express
let sessionCookie: string

beforeAll(async () => {
  ;({ app, sessionCookie } = await setupAuthenticatedTaskApp('csrf-guard'))
})

describe('CSRF Origin / Sec-Fetch-Site guard integration', () => {
  it('rejects cookie-authenticated mutating request with untrusted Origin (403)', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'https://evil.example.com')
      .send({ name: 'Evil Project' })

    expect(res.status).toBe(403)
  })

  it('rejects cookie-authenticated mutating request with missing Origin and Sec-Fetch-Site (403)', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .send({ name: 'No Origin Project' })

    expect(res.status).toBe(403)
  })

  it('allows cookie-authenticated mutating request with Sec-Fetch-Site: same-origin', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Sec-Fetch-Site', 'same-origin')
      .send({ name: 'Same Origin Project' })

    expect(res.status).not.toBe(401)
    expect(res.status).not.toBe(403)
  })

  it('does not apply CSRF origin guard to requireBackupKey routes', async () => {
    const res = await request(app)
      .post('/api/backup-jobs/report')
      .set('Authorization', 'Bearer invalid-backup-key')
      .send({})

    expect(res.status).toBe(401)
  })
})
