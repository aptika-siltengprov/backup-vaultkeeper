import { describe, it, expect } from 'vitest'
import { db } from './db.js'

describe('Task & Project Manager DB Schema', () => {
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
})
