import { describe, it, expect, beforeAll } from 'vitest'
import { db } from '../db.js'
import { initDatabase } from '../db-init-service.js'
import { seedProdMockData } from './prod-seed-service.js'
import { getDashboardStats } from './dashboard-service.js'
import { getMyFocus } from './my-focus-service.js'
import { getUptimeOverview } from './uptime-overview-service.js'

function getCount(query: string): number {
  const row = db.prepare(query).get()
  if (row && typeof row === 'object' && 'count' in row && typeof row.count === 'number') {
    return row.count
  }
  return 0
}

describe('prod-seed-service', () => {
  beforeAll(() => {
    initDatabase()
  })

  it('successfully seeds balanced production mock dataset', async () => {
    await seedProdMockData({ clean: true, seedUsers: false })

    // Verify storage targets
    expect(getCount('SELECT COUNT(*) as count FROM storage_targets')).toBe(5)

    // Verify apps & tags
    expect(getCount('SELECT COUNT(*) as count FROM apps')).toBe(7)
    expect(getCount('SELECT COUNT(*) as count FROM tags')).toBeGreaterThanOrEqual(6)

    // Verify app keys (active + revoked)
    expect(getCount('SELECT COUNT(*) as count FROM app_keys')).toBe(8)
    expect(getCount('SELECT COUNT(*) as count FROM app_keys WHERE revoked_at IS NOT NULL')).toBe(2)

    // Verify backup jobs & verifications
    expect(getCount('SELECT COUNT(*) as count FROM backup_jobs')).toBe(28)
    expect(getCount("SELECT COUNT(*) as count FROM backup_jobs WHERE status = 'in_progress'")).toBe(
      2,
    )
    expect(getCount('SELECT COUNT(*) as count FROM backup_file_verifications')).toBe(12)

    // Verify project manager (projects, milestones, labels, tasks, subtasks)
    expect(getCount('SELECT COUNT(*) as count FROM projects')).toBe(4) // 3 active + 1 archived
    expect(getCount('SELECT COUNT(*) as count FROM milestones')).toBe(5)
    expect(getCount('SELECT COUNT(*) as count FROM task_labels')).toBe(8)
    expect(getCount('SELECT COUNT(*) as count FROM tasks')).toBe(22)
    expect(getCount('SELECT COUNT(*) as count FROM subtasks')).toBeGreaterThanOrEqual(10)

    // Verify uptime monitoring fleet
    expect(getCount('SELECT COUNT(*) as count FROM uptime_projects')).toBe(3)
    expect(getCount('SELECT COUNT(*) as count FROM uptime_services')).toBe(5)
    expect(getCount('SELECT COUNT(*) as count FROM uptime_monitors')).toBe(8)
    expect(getCount('SELECT COUNT(*) as count FROM uptime_check_results')).toBeGreaterThanOrEqual(
      100,
    )
    expect(getCount('SELECT COUNT(*) as count FROM uptime_hourly_metrics')).toBeGreaterThanOrEqual(
      150,
    )
    expect(getCount('SELECT COUNT(*) as count FROM uptime_incidents')).toBe(3)
    expect(getCount('SELECT COUNT(*) as count FROM uptime_system_heartbeats')).toBe(2)
  })

  it('is idempotent when re-run with clean: true', async () => {
    // Re-run seeder a second time
    await seedProdMockData({ clean: true, seedUsers: false })

    expect(getCount('SELECT COUNT(*) as count FROM apps')).toBe(7)
    expect(getCount('SELECT COUNT(*) as count FROM tasks')).toBe(22)
    expect(getCount('SELECT COUNT(*) as count FROM uptime_monitors')).toBe(8)
  })

  it('populates views queried by the frontend', async () => {
    await seedProdMockData({ clean: true, seedUsers: false })

    // 1. Dashboard stats
    const dash = getDashboardStats()
    expect(dash.apps_count).toBe(7)
    expect(dash.storage_targets_count).toBe(5)
    expect(dash.active_jobs_count).toBe(2)
    expect(dash.recent_jobs.length).toBe(10)
    expect(dash.jobs_by_status.success).toBeGreaterThan(0)
    expect(dash.jobs_by_status.failed).toBeGreaterThan(0)

    // 2. My Focus view
    const today = new Date().toISOString().slice(0, 10)
    const focus = getMyFocus(today)
    expect(focus.overdue.length).toBeGreaterThan(0)
    expect(focus.inProgress.length).toBeGreaterThan(0)
    expect(focus.dueNext7Days.length).toBeGreaterThan(0)

    // 3. Uptime Overview
    const overview = getUptimeOverview()
    expect(overview.fleet_counts.total).toBe(8)
    expect(overview.fleet_counts.up).toBeGreaterThan(0)
    expect(overview.fleet_counts.down).toBe(1)
    expect(overview.fleet_counts.degraded).toBe(1)
    expect(overview.fleet_counts.paused).toBe(1)
    expect(overview.active_incidents.length).toBe(1)
    expect(overview.recent_recoveries.length).toBeGreaterThanOrEqual(1)
    expect(overview.ssl_warnings.length).toBeGreaterThanOrEqual(1)
    expect(overview.self_monitoring.scheduler.healthy).toBe(true)
    expect(overview.self_monitoring.worker.healthy).toBe(true)
  })
})
