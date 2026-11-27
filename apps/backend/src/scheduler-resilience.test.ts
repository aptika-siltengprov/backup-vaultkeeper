import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db.js'
import { initDatabase } from './db-init-service.js'
import { logger } from './utils/logger.js'
import { resetSchedulerState, runSchedulerTick, runVerificationTick } from './scheduler.js'

describe('scheduler resilience & heartbeat', () => {
  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
    resetSchedulerState()
    db.prepare('DELETE FROM process_heartbeats WHERE process_name = ?').run('scheduler')
    vi.clearAllMocks()
  })

  it('skips overlapping verification tick with warning log when previous tick is still in-flight', async () => {
    const now = new Date()
    let releaseFirst!: () => void
    const firstBlocked = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const runner = vi.fn(async () => {
      await firstBlocked
    })
    const warnSpy = vi.spyOn(logger, 'warn')

    const firstTick = runVerificationTick(now, runner)
    await new Promise((r) => setTimeout(r, 10))

    const secondTick = await runVerificationTick(new Date(now.getTime() + 60_000), runner)
    expect(secondTick).toBe(false)
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('overlap'))

    releaseFirst()
    expect(await firstTick).toBe(true)
    expect(runner).toHaveBeenCalledTimes(1)
  })

  it('persists last_processed_minute and computes missed minutes across simulated restarts', async () => {
    const t0 = new Date('2026-11-24T10:00:00.000Z')
    const runner = vi
      .fn<(minutes: Date[], now: Date) => Promise<void>>()
      .mockResolvedValue(undefined)

    await runSchedulerTick(t0, runner)
    expect(runner).toHaveBeenCalledTimes(1)
    expect(runner.mock.calls[0][0].map((d: Date) => d.getTime())).toEqual([t0.getTime()])

    const rowAfterT0 = db
      .prepare('SELECT last_processed_minute FROM process_heartbeats WHERE process_name = ?')
      .get('scheduler') as { last_processed_minute: number | null } | undefined
    expect(rowAfterT0?.last_processed_minute).toBe(t0.getTime())

    // Simulate process restart: clear in-memory state while keeping SQLite state
    resetSchedulerState()
    runner.mockClear()

    // Jump 3 minutes ahead: hydrates from SQLite and passes missed minutes 10:01..10:03
    const t3 = new Date(t0.getTime() + 3 * 60_000)
    await runSchedulerTick(t3, runner)
    expect(runner).toHaveBeenCalledTimes(1)
    expect(runner.mock.calls[0][0].map((d: Date) => d.getTime())).toEqual([
      t0.getTime() + 60_000,
      t0.getTime() + 120_000,
      t3.getTime(),
    ])

    const rowAfterT3 = db
      .prepare('SELECT last_processed_minute FROM process_heartbeats WHERE process_name = ?')
      .get('scheduler') as { last_processed_minute: number | null } | undefined
    expect(rowAfterT3?.last_processed_minute).toBe(t3.getTime())
  })

  it('upserts scheduler heartbeat row in process_heartbeats at the end of every tick', async () => {
    const now = new Date()
    const runner = vi.fn().mockResolvedValue(undefined)
    await runSchedulerTick(now, runner)

    const row = db
      .prepare('SELECT * FROM process_heartbeats WHERE process_name = ?')
      .get('scheduler') as
      | {
          process_name: string
          last_tick_at: string
          last_tick_duration_ms: number
          status: string
          updated_at: string
        }
      | undefined

    expect(row).toBeDefined()
    expect(row?.process_name).toBe('scheduler')
    expect(row?.status).toBe('ok')
    expect(typeof row?.last_tick_duration_ms).toBe('number')
    expect(row?.last_tick_duration_ms).toBeGreaterThanOrEqual(0)
  })

  it('caps catch-up window at SCHEDULER_MAX_CATCHUP_MINUTES and skips older misses', async () => {
    const t0 = new Date('2026-11-24T10:00:00.000Z')
    const runner = vi
      .fn<(minutes: Date[], now: Date) => Promise<void>>()
      .mockResolvedValue(undefined)

    await runSchedulerTick(t0, runner)
    expect(runner).toHaveBeenCalledTimes(1)

    // Simulate restart and jump 90 minutes ahead to 11:30
    // Capped 60-minute window is 10:31..11:30
    resetSchedulerState()
    runner.mockClear()

    const t90 = new Date(t0.getTime() + 90 * 60_000)
    await runSchedulerTick(t90, runner)
    expect(runner).toHaveBeenCalledTimes(1)

    const passedMinutes = runner.mock.calls[0][0].map((d: Date) => d.getTime())
    expect(passedMinutes).toHaveLength(60)
    expect(passedMinutes[0]).toBe(t0.getTime() + 31 * 60_000)
    expect(passedMinutes[passedMinutes.length - 1]).toBe(t90.getTime())
  })
})
