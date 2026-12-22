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

  it('adds allowed_origin to git_credentials and backfills only unambiguous HTTPS origins', () => {
    const now = new Date().toISOString()
    const cols = db.prepare('PRAGMA table_info(git_credentials)').all() as Array<{
      name: string
      notnull: number
    }>
    const allowedOriginCol = cols.find((c) => c.name === 'allowed_origin')
    expect(allowedOriginCol).toBeDefined()
    expect(allowedOriginCol?.notnull).toBe(0)

    const projRes = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`CredBackfillProj-${Date.now()}`, `CB${Date.now() % 10000}`, now, now)
    const projectId = Number(projRes.lastInsertRowid)

    const insertCred = db.prepare(
      `INSERT INTO git_credentials (label, username, token_encrypted, allowed_origin, created_at, updated_at)
       VALUES (?, NULL, 'enc:tok', NULL, ?, ?)`,
    )
    const singleOriginId = Number(insertCred.run(`Single-${Date.now()}`, now, now).lastInsertRowid)
    const multiOriginId = Number(insertCred.run(`Multi-${Date.now()}`, now, now).lastInsertRowid)
    const httpMixedId = Number(insertCred.run(`HttpMix-${Date.now()}`, now, now).lastInsertRowid)
    const unlinkedId = Number(insertCred.run(`Unlinked-${Date.now()}`, now, now).lastInsertRowid)

    const insertTarget = db.prepare(
      `INSERT INTO dependency_targets (project_id, name, source_type, ecosystem, repo_url, git_credential_id, schedule, created_at, updated_at)
       VALUES (?, ?, 'git', 'node', ?, ?, 'manual', ?, ?)`,
    )
    insertTarget.run(projectId, 'GH 1', 'https://github.com/acme/one.git', singleOriginId, now, now)
    insertTarget.run(
      projectId,
      'GH 2',
      'https://GITHUB.COM:443/acme/two.git',
      singleOriginId,
      now,
      now,
    )
    insertTarget.run(
      projectId,
      'Multi 1',
      'https://github.com/acme/one.git',
      multiOriginId,
      now,
      now,
    )
    insertTarget.run(
      projectId,
      'Multi 2',
      'https://gitlab.com/acme/two.git',
      multiOriginId,
      now,
      now,
    )
    insertTarget.run(projectId, 'Http 1', 'http://git.internal/acme/one.git', httpMixedId, now, now)

    initDatabase()

    const getOrigin = (id: number) =>
      (
        db.prepare('SELECT allowed_origin FROM git_credentials WHERE id = ?').get(id) as {
          allowed_origin: string | null
        }
      ).allowed_origin

    expect(getOrigin(singleOriginId)).toBe('https://github.com')
    expect(getOrigin(multiOriginId)).toBeNull()
    expect(getOrigin(httpMixedId)).toBeNull()
    expect(getOrigin(unlinkedId)).toBeNull()

    db.prepare('DELETE FROM dependency_targets WHERE project_id = ?').run(projectId)
    db.prepare('DELETE FROM git_credentials WHERE id IN (?, ?, ?, ?)').run(
      singleOriginId,
      multiOriginId,
      httpMixedId,
      unlinkedId,
    )
    db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
  })

  it('enforces enum CHECK constraints on dependency tables for fresh databases', () => {
    const now = new Date().toISOString()
    const projRes = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`DepCheckProj-${Date.now()}`, `DC${Date.now() % 10000}`, now, now)
    const projectId = Number(projRes.lastInsertRowid)

    expect(() =>
      db
        .prepare(
          `INSERT INTO dependency_targets (project_id, name, source_type, ecosystem, schedule, created_at, updated_at)
           VALUES (?, 'Bad Source', 'ftp', 'node', 'manual', ?, ?)`,
        )
        .run(projectId, now, now),
    ).toThrow(/CHECK constraint failed/i)

    expect(() =>
      db
        .prepare(
          `INSERT INTO dependency_targets (project_id, name, source_type, ecosystem, schedule, created_at, updated_at)
           VALUES (?, 'Bad Eco', 'local', 'rust', 'manual', ?, ?)`,
        )
        .run(projectId, now, now),
    ).toThrow(/CHECK constraint failed/i)

    const targetRes = db
      .prepare(
        `INSERT INTO dependency_targets (project_id, name, source_type, ecosystem, local_path, schedule, created_at, updated_at)
         VALUES (?, 'Valid Target', 'local', 'node', '/tmp/ok', 'manual', ?, ?)`,
      )
      .run(projectId, now, now)
    const targetId = Number(targetRes.lastInsertRowid)

    expect(() =>
      db
        .prepare(
          `INSERT INTO dependency_scans (target_id, status, trigger_type, started_at)
           VALUES (?, 'pending', 'manual', ?)`,
        )
        .run(targetId, now),
    ).toThrow(/CHECK constraint failed/i)

    expect(() =>
      db
        .prepare(
          `INSERT INTO dependency_packages (target_id, name, current_version, update_type, ecosystem)
           VALUES (?, 'lodash', '4.17.21', 'breaking', 'node')`,
        )
        .run(targetId),
    ).toThrow(/CHECK constraint failed/i)

    expect(() =>
      db
        .prepare(
          `INSERT INTO dependency_vulnerabilities (target_id, package_name, installed_version, advisory_id, severity)
           VALUES (?, 'lodash', '4.17.21', 'GHSA-test', 'extreme')`,
        )
        .run(targetId),
    ).toThrow(/CHECK constraint failed/i)

    db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
  })
})
