import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initDatabase } from './db-init-service.js'
import { db } from './db.js'
import { createApp } from './services/apps-service.js'
import { createJob } from './services/backup-jobs-service.js'
import { createStorageTarget } from './services/storage-targets-service.js'

vi.mock(import('./scheduler-cron.js'), () => ({
  cronMatches: vi.fn(),
}))

vi.mock(import('./services/trigger-sender.js'), () => ({
  sendTrigger: vi.fn(),
}))

import { cronMatches } from './scheduler-cron.js'
import { alignToMinute, executeTick, gracefulShutdown, startScheduler } from './scheduler.js'

import { sendTrigger } from './services/trigger-sender.js'
import { logger } from './utils/logger.js'

describe('scheduler executeTick', () => {
  let appId: number
  let targetId: number

  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
    db.prepare('DELETE FROM backup_file_verifications').run()
    db.prepare('DELETE FROM backup_jobs').run()
    db.prepare('DELETE FROM app_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM apps').run()
    db.prepare('DELETE FROM storage_targets').run()

    const target = createStorageTarget({
      name: 'Scheduler Test Target',
      type: 'local',
      local_path: '/tmp/scheduler-test',
    })
    targetId = target.id

    vi.mocked(cronMatches).mockReset()
    vi.mocked(sendTrigger).mockReset()
    vi.mocked(sendTrigger).mockResolvedValue({ success: true, status: 200 })
  })

  it('creates a scheduled backup job when backup_schedule matches', async () => {
    const app = createApp({
      name: 'Backup Schedule App',
      url: 'http://localhost:3000',
      status: 'active',
      backup_schedule: '0 2 * * *',
      default_storage_target_id: targetId,
    })
    appId = app.id

    vi.mocked(cronMatches).mockReturnValue(true)

    const now = new Date(2026, 5, 24, 2, 0)
    await executeTick(now)

    const jobs = db
      .prepare('SELECT id, app_id, triggered_by, status FROM backup_jobs WHERE app_id = ?')
      .all(appId) as any[]

    expect(jobs).toHaveLength(1)
    expect(jobs[0].triggered_by).toBe('scheduled')
    expect(jobs[0].status).toBe('triggered')
  })

  it('does not create backup job when backup_schedule does not match', async () => {
    const app = createApp({
      name: 'No Match App',
      url: 'http://localhost:3000',
      status: 'active',
      backup_schedule: '0 2 * * *',
      default_storage_target_id: targetId,
    })
    appId = app.id

    vi.mocked(cronMatches).mockReturnValue(false)

    await executeTick(new Date(2026, 5, 24, 3, 0))

    const jobs = db.prepare('SELECT id FROM backup_jobs WHERE app_id = ?').all(appId) as any[]
    expect(jobs).toHaveLength(0)
  })

  it('creates scheduled verification when verification_schedule matches', async () => {
    const app = createApp({
      name: 'Verification Schedule App',
      url: 'http://localhost:3000',
      status: 'active',
      verification_schedule: '0 3 * * *',
    })
    appId = app.id

    // Create a successful job to verify
    const job = createJob({
      app_id: appId,
      storage_target_id: targetId,
      triggered_by: 'manual',
      status: 'success',
      bytes_uploaded: 1000,
      file_path: 'sched-verify-test.tar.gz',
    })

    vi.mocked(cronMatches).mockReturnValue(true)

    await executeTick(new Date(2026, 5, 24, 3, 0))

    const verifications = db
      .prepare(
        'SELECT id, backup_job_id, status, verified_by FROM backup_file_verifications WHERE backup_job_id = ?',
      )
      .all(job.id) as any[]
    expect(verifications).toHaveLength(1)
    expect(verifications[0].verified_by).toBe('system')
  })

  it('does nothing for apps with null schedules', async () => {
    const app = createApp({
      name: 'Null Schedule App',
      url: 'http://localhost:3000',
      status: 'active',
    })
    appId = app.id

    vi.mocked(cronMatches).mockReturnValue(true)

    await executeTick(new Date(2026, 5, 24, 2, 0))

    const jobs = db.prepare('SELECT id FROM backup_jobs WHERE app_id = ?').all(appId) as any[]
    expect(jobs).toHaveLength(0)
  })

  it('handles error in one app without affecting other apps', async () => {
    const goodApp = createApp({
      name: 'Good App',
      url: 'http://localhost:3000',
      status: 'active',
      backup_schedule: '0 2 * * *',
      default_storage_target_id: targetId,
    })

    // App without default storage target will log a warning but not error
    const noTargetApp = createApp({
      name: 'No Target App',
      url: 'http://localhost:3000',
      status: 'active',
      backup_schedule: '0 2 * * *',
    })

    vi.mocked(cronMatches).mockReturnValue(true)

    await executeTick(new Date(2026, 5, 24, 2, 0))

    const goodJobs = db
      .prepare('SELECT id FROM backup_jobs WHERE app_id = ?')
      .all(goodApp.id) as any[]
    expect(goodJobs).toHaveLength(1)

    const noTargetJobs = db
      .prepare('SELECT id FROM backup_jobs WHERE app_id = ?')
      .all(noTargetApp.id) as any[]
    expect(noTargetJobs).toHaveLength(0)
  })

  it('only evaluates backup_schedule for matching apps', async () => {
    const app = createApp({
      name: 'Backup Only App',
      url: 'http://localhost:3000',
      status: 'active',
      backup_schedule: '0 2 * * *',
      default_storage_target_id: targetId,
    })
    appId = app.id

    vi.mocked(cronMatches).mockImplementation((expr: string) => {
      return expr === '0 2 * * *'
    })

    await executeTick(new Date(2026, 5, 24, 2, 0))

    const jobs = db.prepare('SELECT id FROM backup_jobs WHERE app_id = ?').all(appId) as any[]
    expect(jobs).toHaveLength(1)

    const verifications = db.prepare('SELECT id FROM backup_file_verifications').all() as any[]
    expect(verifications).toHaveLength(0)
  })

  it('logs a warning when verification schedule matches but no successful backup jobs exist', async () => {
    const app = createApp({
      name: 'No Success Jobs App',
      url: 'http://localhost:3000',
      status: 'active',
      verification_schedule: '0 3 * * *',
    })
    appId = app.id

    vi.mocked(cronMatches).mockReturnValue(true)
    const warnSpy = vi.spyOn(logger, 'warn').mockReturnValue(logger)

    await executeTick(new Date(2026, 5, 24, 3, 0))

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('No successful backup jobs found for app'),
      app.id,
    )
    warnSpy.mockRestore()
  })

  it('logs a warning when all scheduled verification attempts in the fallback loop fail', async () => {
    const app = createApp({
      name: 'All Fail Verification App',
      url: 'http://localhost:3000',
      status: 'active',
      verification_schedule: '0 3 * * *',
    })
    appId = app.id

    for (let i = 0; i < 3; i++) {
      createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'success',
        bytes_uploaded: 1000,
        file_path: `sched-all-fail-job${i}.tar.gz`,
        triggered_at: `2026-06-21T${10 + i}:00:00.000Z`,
      })
    }

    vi.mocked(cronMatches).mockReturnValue(true)
    const warnSpy = vi.spyOn(logger, 'warn').mockReturnValue(logger)

    await executeTick(new Date(2026, 5, 24, 3, 0))

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('All scheduled verification attempts failed for app'),
      app.id,
    )
    warnSpy.mockRestore()
  })

  describe('scheduler process lifecycle', () => {
    it('aligns to minute correctly', () => {
      const now1 = new Date(2026, 5, 24, 12, 30, 45) // 45 seconds
      expect(alignToMinute(now1)).toBe(15000)

      const now2 = new Date(2026, 5, 24, 12, 30, 0) // 0 seconds
      expect(alignToMinute(now2)).toBe(60000)
    })

    it('gracefully shuts down without crashing', () => {
      const infoSpy = vi.spyOn(logger, 'info').mockReturnValue(logger)

      gracefulShutdown('SIGTERM', false)

      expect(infoSpy).toHaveBeenCalledWith(
        expect.stringContaining('%s received — shutting down scheduler'),
        'SIGTERM',
      )
      expect(infoSpy).toHaveBeenCalledWith('Scheduler stopped')

      infoSpy.mockRestore()
    })

    it('starts scheduler process successfully', async () => {
      const infoSpy = vi.spyOn(logger, 'info').mockReturnValue(logger)
      const debugSpy = vi.spyOn(logger, 'debug').mockReturnValue(logger)
      vi.spyOn(globalThis, 'setTimeout').mockImplementation(() => {
        return 123 as any
      })

      await startScheduler()

      expect(infoSpy).toHaveBeenCalledWith('Scheduler process started')
      expect(debugSpy).toHaveBeenCalledWith(
        expect.stringContaining('Scheduler aligning to next minute'),
        expect.any(Number),
      )

      infoSpy.mockRestore()
      debugSpy.mockRestore()
      vi.restoreAllMocks()
    })
  })
})
