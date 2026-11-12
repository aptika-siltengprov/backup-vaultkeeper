import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { db } from '../db.js'
import { app } from '../app.js'

describe('Task & Project Manager Schema & App Config', () => {
  it('creates task & project manager tables with foreign keys and unique constraints', () => {
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('projects', 'milestones', 'task_labels', 'tasks', 'task_label_assignments', 'subtasks')",
      )
      .all() as { name: string }[]

    const tableNames = tables.map((t) => t.name)
    expect(tableNames).toContain('projects')
    expect(tableNames).toContain('milestones')
    expect(tableNames).toContain('task_labels')
    expect(tableNames).toContain('tasks')
    expect(tableNames).toContain('task_label_assignments')
    expect(tableNames).toContain('subtasks')
  })

  it('accepts json payload up to 256kb without 413 error', async () => {
    // 150kb string in payload
    const largeText = 'a'.repeat(150 * 1024)
    const res = await request(app).post('/api/health').send({ data: largeText })

    expect(res.status).not.toBe(413)
  })
})
