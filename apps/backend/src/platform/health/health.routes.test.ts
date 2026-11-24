import { describe, it, expect, beforeEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import { healthRouter } from './health.routes.js'
import { db } from '../../db.js'

describe('healthRouter', () => {
  const app = express()
  app.use('/health', healthRouter)

  beforeEach(() => {
    db.prepare('DELETE FROM process_heartbeats WHERE process_name = ?').run('scheduler')
  })

  it('GET /health returns 200 with status ok, timestamp, and unknown scheduler when absent', async () => {
    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
    expect(typeof res.body.uptime).toBe('number')
    expect(typeof res.body.timestamp).toBe('string')
    expect(res.body.scheduler).toEqual({
      status: 'unknown',
      lastTickAt: null,
      lastTickDurationMs: null,
    })
  })

  it('GET /health returns scheduler status ok when last_tick_at is within 3 minutes', async () => {
    const recent = new Date(Date.now() - 60_000).toISOString()
    db.prepare(
      `INSERT INTO process_heartbeats (process_name, last_tick_at, last_tick_duration_ms, status, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run('scheduler', recent, 42, 'ok', recent)

    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body.scheduler).toEqual({
      status: 'ok',
      lastTickAt: recent,
      lastTickDurationMs: 42,
    })
  })

  it('GET /health returns scheduler status stale with HTTP 200 when last_tick_at is older than 3 minutes', async () => {
    const stale = new Date(Date.now() - 4 * 60_000).toISOString()
    db.prepare(
      `INSERT INTO process_heartbeats (process_name, last_tick_at, last_tick_duration_ms, status, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run('scheduler', stale, 120, 'ok', stale)

    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body.scheduler).toEqual({
      status: 'stale',
      lastTickAt: stale,
      lastTickDurationMs: 120,
    })
  })
})
