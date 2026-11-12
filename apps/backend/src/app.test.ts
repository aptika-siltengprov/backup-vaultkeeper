import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { app } from './app.js'

describe('Express app', () => {
  describe('GET /api/health', () => {
    it('returns 200 with status ok', async () => {
      const res = await request(app).get('/api/health')
      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('status', 'ok')
      expect(res.body).toHaveProperty('uptime')
      expect(res.body).toHaveProperty('timestamp')
    })
  })

  describe('CORS credentials', () => {
    it('includes Access-Control-Allow-Credentials header', async () => {
      const res = await request(app).options('/api/health').set('Origin', 'http://localhost:5173')
      expect(res.headers['access-control-allow-credentials']).toBe('true')
    })
  })

  describe('unknown routes', () => {
    it('returns 404 for non-existent routes', async () => {
      const res = await request(app).get('/api/nonexistent')
      expect(res.status).toBe(404)
      expect(res.body).toHaveProperty('status', 'error')
    })
  })

  describe('request body limits', () => {
    it('accepts JSON payload up to 256kb without 413 error', async () => {
      const largeText = 'a'.repeat(250 * 1024)
      const res = await request(app).post('/api/health').send({ data: largeText })
      expect(res.status).not.toBe(413)
    })

    it('accepts URL-encoded payload up to 256kb without 413 error', async () => {
      const largeText = 'a'.repeat(250 * 1024)
      const res = await request(app).post('/api/health').type('form').send({ data: largeText })
      expect(res.status).not.toBe(413)
    })
  })
})
