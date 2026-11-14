import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import {
  setupStorageTargetsTestAuth,
  resetStorageTargetsDb,
} from './storage-targets-test-helpers.js'

describe('Apps API - Logo SVG Sanitization & Security Headers', () => {
  let app: Express
  let sessionCookie: string
  let uploadedFiles: string[] = []

  beforeAll(async () => {
    const auth = await setupStorageTargetsTestAuth()
    app = auth.app
    sessionCookie = auth.sessionCookie
  })

  beforeEach(() => {
    resetStorageTargetsDb()
  })

  afterEach(() => {
    for (const filePath of uploadedFiles) {
      try {
        const fullPath = path.resolve(process.cwd(), filePath)
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath)
        }
      } catch {
        // Ignore cleanup errors
      }
    }
    uploadedFiles = []
  })

  it('strips <script> tags from SVG upload but preserves visual elements', async () => {
    const svgContent = '<svg><path d="M10 10" /><script>alert("XSS")</script></svg>'
    const res = await request(app)
      .post('/api/apps')
      .set('Cookie', sessionCookie)
      .field('name', 'SVG Script App')
      .field('url', 'http://localhost')
      .field('status', 'active')
      .attach('logo', Buffer.from(svgContent), {
        filename: 'xss.svg',
        contentType: 'image/svg+xml',
      })

    expect(res.status).toBe(201)
    expect(res.body.logo_path).toBeDefined()
    uploadedFiles.push(res.body.logo_path)

    const savedContent = fs.readFileSync(path.resolve(process.cwd(), res.body.logo_path), 'utf-8')
    expect(savedContent).toContain('path')
    expect(savedContent).not.toContain('script')
  })

  it('strips inline event handlers (on*) from SVG upload', async () => {
    const svgContent = '<svg><rect onload="alert(1)" width="10" height="10" /></svg>'
    const res = await request(app)
      .post('/api/apps')
      .set('Cookie', sessionCookie)
      .field('name', 'SVG Onload App')
      .field('url', 'http://localhost')
      .field('status', 'active')
      .attach('logo', Buffer.from(svgContent), {
        filename: 'onload.svg',
        contentType: 'image/svg+xml',
      })

    expect(res.status).toBe(201)
    uploadedFiles.push(res.body.logo_path)

    const savedContent = fs.readFileSync(path.resolve(process.cwd(), res.body.logo_path), 'utf-8')
    expect(savedContent).toContain('rect')
    expect(savedContent).not.toContain('onload')
  })

  it('removes <foreignObject> and iframe elements from SVG upload', async () => {
    const svgContent =
      '<svg><foreignObject width="100" height="100"><iframe>some text</iframe></foreignObject><circle cx="5" cy="5" r="5" /></svg>'
    const res = await request(app)
      .post('/api/apps')
      .set('Cookie', sessionCookie)
      .field('name', 'SVG ForeignObject App')
      .field('url', 'http://localhost')
      .field('status', 'active')
      .attach('logo', Buffer.from(svgContent), {
        filename: 'foreign.svg',
        contentType: 'image/svg+xml',
      })

    expect(res.status).toBe(201)
    uploadedFiles.push(res.body.logo_path)

    const savedContent = fs.readFileSync(path.resolve(process.cwd(), res.body.logo_path), 'utf-8')
    expect(savedContent).toContain('circle')
    expect(savedContent).not.toContain('foreignObject')
    expect(savedContent).not.toContain('iframe')
  })

  it('removes javascript: URLs from href attributes', async () => {
    const svgContent = '<svg><a href="javascript:alert(1)"><path d="M1" /></a></svg>'
    const res = await request(app)
      .post('/api/apps')
      .set('Cookie', sessionCookie)
      .field('name', 'SVG Javascript URL App')
      .field('url', 'http://localhost')
      .field('status', 'active')
      .attach('logo', Buffer.from(svgContent), {
        filename: 'jsurl.svg',
        contentType: 'image/svg+xml',
      })

    expect(res.status).toBe(201)
    uploadedFiles.push(res.body.logo_path)

    const savedContent = fs.readFileSync(path.resolve(process.cwd(), res.body.logo_path), 'utf-8')
    expect(savedContent).toContain('path')
    expect(savedContent).not.toContain('javascript:')
  })

  it('removes <style> elements with @import or url() pointing to external resources', async () => {
    const svgWithImport =
      '<svg viewBox="0 0 100 100"><style>@import url("http://malicious.com/style.css"); rect { fill: red; }</style><rect width="10" height="10" /></svg>'
    const res1 = await request(app)
      .post('/api/apps')
      .set('Cookie', sessionCookie)
      .field('name', 'SVG Style Import App')
      .field('url', 'http://localhost')
      .field('status', 'active')
      .attach('logo', Buffer.from(svgWithImport), {
        filename: 'style-import.svg',
        contentType: 'image/svg+xml',
      })

    expect(res1.status).toBe(201)
    uploadedFiles.push(res1.body.logo_path)

    const savedContent1 = fs.readFileSync(path.resolve(process.cwd(), res1.body.logo_path), 'utf-8')
    expect(savedContent1).not.toContain('style')

    const svgWithExternalUrl =
      '<svg viewBox="0 0 100 100"><style>rect { background: url("https://malicious.com/image.png"); }</style><rect width="10" height="10" /></svg>'
    const res2 = await request(app)
      .post('/api/apps')
      .set('Cookie', sessionCookie)
      .field('name', 'SVG Style External Url App')
      .field('url', 'http://localhost')
      .field('status', 'active')
      .attach('logo', Buffer.from(svgWithExternalUrl), {
        filename: 'style-url.svg',
        contentType: 'image/svg+xml',
      })

    expect(res2.status).toBe(201)
    uploadedFiles.push(res2.body.logo_path)

    const savedContent2 = fs.readFileSync(path.resolve(process.cwd(), res2.body.logo_path), 'utf-8')
    expect(savedContent2).not.toContain('style')
  })

  it('preserves clean SVG visual elements and local style references', async () => {
    const svgContent =
      '<svg viewBox="0 0 100 100"><defs><linearGradient id="g"><stop offset="0%" stop-color="red" /></linearGradient></defs><style>.red { fill: url(#g); }</style><rect class="red" width="100" height="100" /></svg>'
    const res = await request(app)
      .post('/api/apps')
      .set('Cookie', sessionCookie)
      .field('name', 'SVG Clean App')
      .field('url', 'http://localhost')
      .field('status', 'active')
      .attach('logo', Buffer.from(svgContent), {
        filename: 'clean.svg',
        contentType: 'image/svg+xml',
      })

    expect(res.status).toBe(201)
    uploadedFiles.push(res.body.logo_path)

    const savedContent = fs.readFileSync(path.resolve(process.cwd(), res.body.logo_path), 'utf-8')
    expect(savedContent).toContain('rect')
    expect(savedContent).toContain('style')
    expect(savedContent).toContain('linearGradient')
  })

  it('leaves non-SVG images (like PNG) untouched', async () => {
    const pngBuffer = Buffer.from('fake-png-binary-data')
    const res = await request(app)
      .post('/api/apps')
      .set('Cookie', sessionCookie)
      .field('name', 'PNG App')
      .field('url', 'http://localhost')
      .field('status', 'active')
      .attach('logo', pngBuffer, { filename: 'test.png', contentType: 'image/png' })

    expect(res.status).toBe(201)
    uploadedFiles.push(res.body.logo_path)

    const savedContent = fs.readFileSync(path.resolve(process.cwd(), res.body.logo_path), 'utf-8')
    expect(savedContent).toBe('fake-png-binary-data')
  })

  it('rejects an SVG that becomes empty/invalid after sanitization with 400', async () => {
    const svgContent = '<svg><script>alert(1)</script></svg>'
    const res = await request(app)
      .post('/api/apps')
      .set('Cookie', sessionCookie)
      .field('name', 'Empty SVG App')
      .field('url', 'http://localhost')
      .field('status', 'active')
      .attach('logo', Buffer.from(svgContent), {
        filename: 'empty.svg',
        contentType: 'image/svg+xml',
      })

    expect(res.status).toBe(400)
    expect(res.body.message).toContain('visual elements')
  })

  it('serves static SVG files with security headers', async () => {
    const svgContent = '<svg><rect width="10" height="10" /></svg>'
    const res = await request(app)
      .post('/api/apps')
      .set('Cookie', sessionCookie)
      .field('name', 'SVG Header App')
      .field('url', 'http://localhost')
      .field('status', 'active')
      .attach('logo', Buffer.from(svgContent), {
        filename: 'header.svg',
        contentType: 'image/svg+xml',
      })

    expect(res.status).toBe(201)
    const logoPath = res.body.logo_path
    uploadedFiles.push(logoPath)

    const staticRes = await request(app).get(`/${logoPath}`)
    expect(staticRes.status).toBe(200)
    expect(staticRes.headers['content-type']).toContain('image/svg+xml')
    expect(staticRes.headers['content-disposition']).toBe('inline')
    expect(staticRes.headers['content-security-policy']).toBe(
      "default-src 'none'; style-src 'self' 'unsafe-inline'; sandbox",
    )
  })
})
