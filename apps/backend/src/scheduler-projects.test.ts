import { describe, it, expect, beforeEach } from 'vitest'
import { db } from './db.js'
import { createProject, updateProject } from './modules/projects/index.js'
import { listSchedulableProjects } from './modules/backup/index.js'

describe('Scheduler listSchedulableProjects', () => {
  beforeEach(() => {
    db.prepare('DELETE FROM projects').run()
  })

  it('skips archived projects and identifies projects eligible for backup trigger vs verification', () => {
    const activeConfigured = createProject({
      name: 'Configured',
      key: 'CFG',
      url: 'https://example.com/backup',
      backupSchedule: '0 * * * *',
    })
    db.prepare('UPDATE projects SET trigger_token_encrypted = ? WHERE id = ?').run(
      'encrypted-token',
      activeConfigured.id,
    )

    const activeNoUrl = createProject({
      name: 'No URL',
      key: 'NUL',
      backupSchedule: '0 * * * *',
    })

    const archivedProj = createProject({
      name: 'Archived',
      key: 'ARC',
      url: 'https://example.com/backup',
      backupSchedule: '0 * * * *',
    })
    updateProject(archivedProj.id, { archived: true })

    const schedulable = listSchedulableProjects()
    const ids = schedulable.map((p) => p.id)

    expect(ids).toContain(activeConfigured.id)
    expect(ids).not.toContain(archivedProj.id)

    const configuredEntry = schedulable.find((p) => p.id === activeConfigured.id)!
    expect(configuredEntry.url).toBe('https://example.com/backup')
    expect(configuredEntry.trigger_token_encrypted).toBeTruthy()

    // Active project without url/trigger_token is not eligible for backup trigger
    const noUrlEntry = schedulable.find((p) => p.id === activeNoUrl.id)
    if (noUrlEntry) {
      expect(noUrlEntry.url).toBeNull()
    }
  })

  it('includes active projects with verification_schedule and skips archived ones', () => {
    const activeVerify = createProject({
      name: 'Verify Active',
      key: 'VFA',
      verificationSchedule: '0 * * * *',
    })
    const archivedVerify = createProject({
      name: 'Verify Archived',
      key: 'VFAR',
      verificationSchedule: '0 * * * *',
    })
    updateProject(archivedVerify.id, { archived: true })

    const schedulable = listSchedulableProjects()
    const ids = schedulable.map((p) => p.id)

    expect(ids).toContain(activeVerify.id)
    expect(ids).not.toContain(archivedVerify.id)
  })
})
