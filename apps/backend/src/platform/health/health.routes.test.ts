import { describe, it, expect } from 'vitest'
import express from 'express'
import request from 'supertest'
import { healthRouter } from './health.routes.js'

describe('healthRouter', () => {
  const app = express()
  app.use('/health', healthRouter)

  it('GET /health returns 200 with status ok and timestamp', async () => {
    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
    expect(typeof res.body.uptime).toBe('number')
    expect(typeof res.body.timestamp).toBe('string')
  })
})
