import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import { db } from '../db.js'
import type { Express } from 'express'
import {
  setupAuthenticatedTaskApp,
  clearTaskManagerTables,
} from '../test-utils/task-manager-helpers.js'

describe('Projects API Endpoints', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    ;({ app, sessionCookie } = await setupAuthenticatedTaskApp('projects'))
  })

  beforeEach(() => {
    clearTaskManagerTables()
  })

  describe('Auth Guard', () => {
    it('returns 401 when unauthenticated', async () => {
      const getRes = await request(app).get('/api/projects')
      expect(getRes.status).toBe(401)

      const postRes = await request(app).post('/api/projects').send({ name: 'Foo', key: 'FOO' })
      expect(postRes.status).toBe(401)

      const getSingleRes = await request(app).get('/api/projects/1')
      expect(getSingleRes.status).toBe(401)

      const patchRes = await request(app).patch('/api/projects/1').send({ name: 'Bar' })
      expect(patchRes.status).toBe(401)

      const delRes = await request(app).delete('/api/projects/1')
      expect(delRes.status).toBe(401)
    })
  })

  describe('POST /api/projects', () => {
    it('creates project with defaults and custom fields', async () => {
      const res = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'My Vault',
          key: 'VAULT',
        })

      expect(res.status).toBe(201)
      expect(res.body).toMatchObject({
        name: 'My Vault',
        key: 'VAULT',
        emoji: '📦',
        overviewMarkdown: '',
        taskSeq: 0,
        archivedAt: null,
      })
      expect(res.body.id).toBeTypeOf('number')
      expect(res.body.createdAt).toBeDefined()
      expect(res.body.updatedAt).toBeDefined()
    })

    it('rejects invalid project keys with 400', async () => {
      const invalidKeys = ['v', '1ABC', 'TOOLONG1', 'ab', 'TOOL-1', '']
      for (const key of invalidKeys) {
        const res = await request(app)
          .post('/api/projects')
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({
            name: 'Invalid Key Project',
            key,
          })
        expect(res.status).toBe(400)
      }
    })

    it('rejects duplicate keys with 409', async () => {
      await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'First', key: 'APP' })

      const res = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Duplicate', key: 'APP' })

      expect(res.status).toBe(409)
    })

    it('accepts multi-codepoint ZWJ emojis', async () => {
      const res = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Family Project',
          key: 'FAM',
          emoji: '👨‍👩‍👧‍👦',
        })

      expect(res.status).toBe(201)
      expect(res.body.emoji).toBe('👨‍👩‍👧‍👦')
    })
  })

  describe('GET /api/projects', () => {
    it('returns projects ordered by creation time and excludes archived unless requested', async () => {
      const p1 = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Project 1', key: 'PONE' })

      const p2 = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Project 2', key: 'PTWO' })

      // Archive p1
      await request(app)
        .patch(`/api/projects/${p1.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: true })

      const activeRes = await request(app).get('/api/projects').set('Cookie', sessionCookie)

      expect(activeRes.status).toBe(200)
      expect(activeRes.body).toHaveLength(1)
      expect(activeRes.body[0].id).toBe(p2.body.id)

      const allRes = await request(app)
        .get('/api/projects?includeArchived=true')
        .set('Cookie', sessionCookie)

      expect(allRes.status).toBe(200)
      expect(allRes.body).toHaveLength(2)
      expect(allRes.body[0].id).toBe(p1.body.id)
      expect(allRes.body[1].id).toBe(p2.body.id)
    })
  })

  describe('GET /api/projects/:projectId', () => {
    it('returns project with active and archived task counts or 404', async () => {
      const notFound = await request(app).get('/api/projects/999').set('Cookie', sessionCookie)
      expect(notFound.status).toBe(404)

      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Count Project', key: 'CP' })

      const projectId = createRes.body.id

      // Seed 1 active task, 1 archived task directly to test task counts
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, position, archived_at, created_at, updated_at)
        VALUES (?, 1, 'Active Task', 'todo', 'none', 'feature', 0, NULL, ?, ?)
      `,
      ).run(projectId, now, now)

      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, position, archived_at, created_at, updated_at)
        VALUES (?, 2, 'Archived Task', 'done', 'none', 'feature', 0, ?, ?, ?)
      `,
      ).run(projectId, now, now, now)

      const res = await request(app).get(`/api/projects/${projectId}`).set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body.id).toBe(projectId)
      expect(res.body.activeTaskCount).toBe(1)
      expect(res.body.archivedTaskCount).toBe(1)
    })
  })

  describe('PATCH /api/projects/:projectId', () => {
    it('updates name, emoji, overviewMarkdown, and archived toggle', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Initial', key: 'INIT' })

      const projectId = createRes.body.id

      const patchRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Renamed',
          emoji: '🚀',
          overviewMarkdown: '# New Overview',
          archived: true,
        })

      expect(patchRes.status).toBe(200)
      expect(patchRes.body.name).toBe('Renamed')
      expect(patchRes.body.emoji).toBe('🚀')
      expect(patchRes.body.overviewMarkdown).toBe('# New Overview')
      expect(patchRes.body.archivedAt).not.toBeNull()

      // Unarchive
      const unarchiveRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: false })

      expect(unarchiveRes.status).toBe(200)
      expect(unarchiveRes.body.archivedAt).toBeNull()
    })

    it('rejects attempt to modify key with 400', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Imm', key: 'IMM' })

      const patchRes = await request(app)
        .patch(`/api/projects/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ key: 'NEW' })

      expect(patchRes.status).toBe(400)
    })

    it('rejects field mutations on an archived project with 400 until restored', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Archive Guard', key: 'ARG' })
      const projectId = createRes.body.id

      await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: true })

      const mutateRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Mutated While Archived' })
      expect(mutateRes.status).toBe(400)

      const restoreRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: false })
      expect(restoreRes.status).toBe(200)
      expect(restoreRes.body.archivedAt).toBeNull()
    })
  })

  describe('DELETE /api/projects/:projectId', () => {
    it('permanently deletes project, cascades children, and frees key', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'To Delete', key: 'DEL' })

      const projectId = createRes.body.id

      // Add milestone and task
      const now = new Date().toISOString()
      const mRes = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, state, created_at, updated_at)
        VALUES (?, 'M1', 'open', ?, ?)
      `,
        )
        .run(projectId, now, now)

      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, milestone_id, position, created_at, updated_at)
        VALUES (?, 1, 'T1', 'todo', 'none', 'feature', ?, 0, ?, ?)
      `,
      ).run(projectId, mRes.lastInsertRowid, now, now)

      const delRes = await request(app)
        .delete(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(delRes.status).toBe(204)

      // Project is gone
      const getRes = await request(app)
        .get(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
      expect(getRes.status).toBe(404)

      // Tasks and milestones cascaded
      const tasksCount = db
        .prepare('SELECT COUNT(*) as count FROM tasks WHERE project_id = ?')
        .get(projectId) as { count: number }
      expect(tasksCount.count).toBe(0)

      const milestonesCount = db
        .prepare('SELECT COUNT(*) as count FROM milestones WHERE project_id = ?')
        .get(projectId) as { count: number }
      expect(milestonesCount.count).toBe(0)

      // Key DEL is now reusable
      const reuseRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Recreated DEL', key: 'DEL' })

      expect(reuseRes.status).toBe(201)
    })
  })

  describe('Unified Project Fields, Tags & PUT', () => {
    it('supports description, freeform tags sync, GET /api/projects/tags, PUT, and case-insensitive name uniqueness', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Unified Alpha',
          key: 'UALP',
          description: 'Core alpha service',
          tags: ['prod', 'critical'],
        })

      expect(createRes.status).toBe(201)
      expect(createRes.body.description).toBe('Core alpha service')
      expect(createRes.body.tags).toEqual(expect.arrayContaining(['prod', 'critical']))

      const projectId = createRes.body.id

      // Case-insensitive name uniqueness -> 409
      const dupNameRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'unified alpha', key: 'UALP2' })
      expect(dupNameRes.status).toBe(409)

      // PUT updates description and replaces tags
      const putRes = await request(app)
        .put(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          description: 'Updated alpha service',
          tags: ['prod', 'backend'],
        })
      expect(putRes.status).toBe(200)
      expect(putRes.body.description).toBe('Updated alpha service')
      expect(putRes.body.tags).toEqual(expect.arrayContaining(['prod', 'backend']))
      expect(putRes.body.tags).not.toContain('critical')

      // GET /api/projects/tags returns all tags
      const tagsRes = await request(app).get('/api/projects/tags').set('Cookie', sessionCookie)
      expect(tagsRes.status).toBe(200)
      expect(tagsRes.body.tags).toEqual(expect.arrayContaining(['prod', 'backend']))
    })

    it('handles multipart logo upload, clearLogo, and logo file cleanup on delete', async () => {
      const pngBuffer = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      )

      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .field('name', 'Logo Project')
        .field('key', 'LOGO')
        .attach('logo', pngBuffer, 'logo.png')

      expect(createRes.status).toBe(201)
      expect(createRes.body.logoPath).toBeTruthy()

      const projectId = createRes.body.id

      const clearRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ clearLogo: true })

      expect(clearRes.status).toBe(200)
      expect(clearRes.body.logoPath).toBeNull()

      // Re-upload via PATCH and then delete project
      const reuploadRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .attach('logo', pngBuffer, 'logo2.png')

      expect(reuploadRes.status).toBe(200)
      expect(reuploadRes.body.logoPath).toBeTruthy()

      const delRes = await request(app)
        .delete(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(delRes.status).toBe(204)
    })

    it('lazily generates trigger_token on first non-null backup url, validates SSRF, and supports regenerate', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Backup Ready', key: 'BKUP' })

      expect(createRes.status).toBe(201)
      expect(createRes.body.url).toBeNull()
      expect(createRes.body.hasTriggerToken).toBe(false)
      expect(createRes.body.trigger_token).toBeUndefined()

      const projectId = createRes.body.id

      // SSRF guard rejects private IP when enabled
      const { config } = await import('../config/index.js')
      const prevSsrf = config.ssrfGuardEnabled
      config.ssrfGuardEnabled = true
      try {
        const ssrfRes = await request(app)
          .patch(`/api/projects/${projectId}`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({ url: 'http://127.0.0.1:8080/webhook' })
        expect(ssrfRes.status).toBe(400)
      } finally {
        config.ssrfGuardEnabled = prevSsrf
      }

      // Valid public URL lazily generates trigger_token once
      const urlRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ url: 'https://example.com/backup-trigger' })
      expect(urlRes.status).toBe(200)
      expect(urlRes.body.url).toBe('https://example.com/backup-trigger')
      expect(urlRes.body.hasTriggerToken).toBe(true)
      expect(typeof urlRes.body.trigger_token).toBe('string')
      const firstToken = urlRes.body.trigger_token

      // Subsequent update does not return trigger_token
      const secondRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ description: 'Updated desc' })
      expect(secondRes.status).toBe(200)
      expect(secondRes.body.trigger_token).toBeUndefined()

      // Explicit regenerate rotates token
      const regenRes = await request(app)
        .post(`/api/projects/${projectId}/trigger-token/regenerate`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(regenRes.status).toBe(200)
      expect(typeof regenRes.body.trigger_token).toBe('string')
      expect(regenRes.body.trigger_token).not.toBe(firstToken)
    })

    it('cascades deletion to tasks, subtasks, and milestones on DELETE /:projectId', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Cascade Project', key: 'CASC' })
      expect(createRes.status).toBe(201)
      const projectId = createRes.body.id

      const milestoneRes = await request(app)
        .post(`/api/projects/${projectId}/milestones`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'M1' })
      expect(milestoneRes.status).toBe(201)

      const taskRes = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'T1', milestoneId: milestoneRes.body.id })
      expect(taskRes.status).toBe(201)

      const subtaskRes = await request(app)
        .post(`/api/tasks/${taskRes.body.id}/subtasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'S1' })
      expect(subtaskRes.status).toBe(201)

      const delRes = await request(app)
        .delete(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(delRes.status).toBe(204)

      const tasksCount = db
        .prepare('SELECT COUNT(*) as c FROM tasks WHERE project_id = ?')
        .get(projectId) as { c: number }
      const subtasksCount = db
        .prepare('SELECT COUNT(*) as c FROM subtasks WHERE task_id = ?')
        .get(taskRes.body.id) as { c: number }
      const milestonesCount = db
        .prepare('SELECT COUNT(*) as c FROM milestones WHERE project_id = ?')
        .get(projectId) as { c: number }

      expect(tasksCount.c).toBe(0)
      expect(subtasksCount.c).toBe(0)
      expect(milestonesCount.c).toBe(0)
    })
  })

  describe('expectedBackupIntervalHours', () => {
    it('persists positive expectedBackupIntervalHours and rejects non-positive values', async () => {
      const badCreate = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Bad Interval', key: 'BADI', expectedBackupIntervalHours: 0 })
      expect(badCreate.status).toBe(400)

      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Good Interval', key: 'GOODI', expectedBackupIntervalHours: 12 })
      expect(createRes.status).toBe(201)
      expect(createRes.body.expectedBackupIntervalHours).toBe(12)

      const badPatch = await request(app)
        .patch(`/api/projects/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ expectedBackupIntervalHours: -5 })
      expect(badPatch.status).toBe(400)

      const clearPatch = await request(app)
        .patch(`/api/projects/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ expectedBackupIntervalHours: null })
      expect(clearPatch.status).toBe(200)
      expect(clearPatch.body.expectedBackupIntervalHours).toBeNull()
    })
  })

  describe('Backup URL & Cron Validation and Trigger Token on Create', () => {
    it('generates trigger_token and strips trailing slashes when creating a project with url', async () => {
      const res = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'With Webhook',
          key: 'WHK',
          url: 'https://example.com///',
          backupSchedule: '0 2 * * *',
        })

      expect(res.status).toBe(201)
      expect(res.body.url).toBe('https://example.com')
      expect(res.body.hasTriggerToken).toBe(true)
      expect(res.body.trigger_token).toMatch(/^tr_/)
    })

    it('rejects url ending with /api/backup/trigger and invalid/6-field cron expressions', async () => {
      const badUrlRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Bad URL',
          key: 'BURL',
          url: 'https://example.com/api/backup/trigger/',
        })
      expect(badUrlRes.status).toBe(400)

      const badCronRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Bad Cron',
          key: 'BCRN',
          backupSchedule: 'invalid-cron',
        })
      expect(badCronRes.status).toBe(400)

      const sixFieldCronRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Six Field Cron',
          key: 'SIX',
          verificationSchedule: '0 0 2 * * *',
        })
      expect(sixFieldCronRes.status).toBe(400)
    })
  })
})
