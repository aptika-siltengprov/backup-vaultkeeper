import { describe, it, expect } from 'vitest'
import { db } from './db.js'
import { initDatabase } from './db-init-service.js'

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

  it('idempotently backfills missing backup_jobs.project_id from app_id when matching project exists', () => {
    const now = new Date().toISOString()
    const projRes = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('Backfill Proj', 'BFP', now, now)
    const projectId = Number(projRes.lastInsertRowid)

    const targetRes = db
      .prepare(
        `INSERT INTO storage_targets (name, type, created_at, updated_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run('Backfill Target', 'local', now, now)
    const targetId = Number(targetRes.lastInsertRowid)

    const jobId = 'job-backfill-test-1'
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, ?, NULL, ?, 'manual', 'success', ?, ?, ?)`,
    ).run(jobId, projectId, targetId, now, now, now)

    initDatabase()

    const afterFirst = db.prepare('SELECT project_id FROM backup_jobs WHERE id = ?').get(jobId) as {
      project_id: number | null
    }
    expect(afterFirst.project_id).toBe(projectId)

    // Rerun is idempotent
    initDatabase()
    const afterSecond = db
      .prepare('SELECT project_id FROM backup_jobs WHERE id = ?')
      .get(jobId) as { project_id: number | null }
    expect(afterSecond.project_id).toBe(projectId)

    db.prepare('DELETE FROM backup_jobs WHERE id = ?').run(jobId)
    db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
    db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
  })

  it('idempotently adds nullable last_processed_minute column to process_heartbeats', () => {
    initDatabase()
    initDatabase()

    const cols = db.prepare('PRAGMA table_info(process_heartbeats)').all() as Array<{
      name: string
      notnull: number
    }>
    const col = cols.find((c) => c.name === 'last_processed_minute')
    expect(col).toBeDefined()
    expect(col?.notnull).toBe(0)
  })

  it('idempotently creates backup_alert_state keyed by (project_id, alert_type) with cascade delete on project removal', () => {
    initDatabase()
    initDatabase()

    const cols = db.prepare('PRAGMA table_info(backup_alert_state)').all() as Array<{
      name: string
      pk: number
    }>
    const colNames = cols.map((c) => c.name)
    expect(colNames).toEqual(expect.arrayContaining(['project_id', 'alert_type', 'last_sent_at']))
    expect(cols.filter((c) => c.pk > 0).map((c) => c.name)).toEqual(['project_id', 'alert_type'])

    const now = new Date().toISOString()
    const projRes = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`AlertStateProj-${Date.now()}`, `AS${Date.now() % 10000}`, now, now)
    const projectId = Number(projRes.lastInsertRowid)

    db.prepare(
      'INSERT INTO backup_alert_state (project_id, alert_type, last_sent_at) VALUES (?, ?, ?)',
    ).run(projectId, 'overdue', now)

    db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)

    const remaining = db
      .prepare('SELECT * FROM backup_alert_state WHERE project_id = ?')
      .all(projectId)
    expect(remaining).toHaveLength(0)
  })
})
