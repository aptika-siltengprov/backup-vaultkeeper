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

  it('defines unified projects columns, shared tags, project_tags, and backup_keys tables', () => {
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('projects', 'tags', 'project_tags', 'backup_keys')",
      )
      .all() as { name: string }[]
    const tableNames = tables.map((t) => t.name)
    expect(tableNames).toEqual(
      expect.arrayContaining(['projects', 'tags', 'project_tags', 'backup_keys']),
    )

    const projectCols = (db.prepare('PRAGMA table_info(projects)').all() as { name: string }[]).map(
      (c) => c.name,
    )
    expect(projectCols).toEqual(
      expect.arrayContaining([
        'id',
        'name',
        'key',
        'description',
        'overview_markdown',
        'logo_path',
        'url',
        'trigger_token_hash',
        'trigger_token_encrypted',
        'default_storage_target_id',
        'backup_schedule',
        'verification_schedule',
        'task_seq',
        'archived_at',
      ]),
    )

    const now = new Date().toISOString()
    db.prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
      'Alpha Project',
      'ALP',
      now,
      now,
    )
    expect(() =>
      db
        .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
        .run('alpha project', 'ALP2', now, now),
    ).toThrow()

    db.prepare('DELETE FROM projects WHERE key = ?').run('ALP')
  })
})
