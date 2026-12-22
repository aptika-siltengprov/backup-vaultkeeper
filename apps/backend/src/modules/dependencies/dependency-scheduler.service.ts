import { AppError } from '../../utils/app-error.js'
import { logger } from '../../utils/logger.js'
import { getProjectById, listProjects } from '../projects/index.js'
import type { DependencyScanRecord } from './dependencies.schemas.js'
import { listScheduledTargets, type ScheduledDependencyTarget } from './dependency-targets.store.js'
import { reconcileStaleDependencyScans, runDependencyScan } from './scanner.service.js'

const FAILED_RETRY_BACKOFF_MS = 6 * 60 * 60 * 1000
const DAILY_INTERVAL_MS = 24 * 60 * 60 * 1000
const WEEKLY_INTERVAL_MS = 7 * DAILY_INTERVAL_MS

export interface DependencySchedulerTickOptions {
  now?: Date
  scanRunner?: (targetId: number, triggerType: 'scheduled') => Promise<DependencyScanRecord>
}

export interface DependencySchedulerTickResult {
  skipped: boolean
  scannedTargetIds: number[]
}

let isTickInFlight = false

export function resetDependencySchedulerState(): void {
  isTickInFlight = false
}

function isTargetDue(target: ScheduledDependencyTarget, nowMs: number): boolean {
  if (target.last_scan_at === null) {
    return true
  }
  const lastScanMs = Date.parse(target.last_scan_at)
  if (Number.isNaN(lastScanMs)) {
    return true
  }
  const intervalMs =
    target.last_scan_status === 'failed'
      ? FAILED_RETRY_BACKOFF_MS
      : target.schedule === 'weekly'
        ? WEEKLY_INTERVAL_MS
        : DAILY_INTERVAL_MS
  return nowMs - lastScanMs >= intervalMs
}

function listDueTargets(now: Date): ScheduledDependencyTarget[] {
  const activeProjectIds = listProjects(false).map((p) => p.id)
  if (activeProjectIds.length === 0) {
    return []
  }

  const nowMs = now.getTime()
  return listScheduledTargets(activeProjectIds).filter((target) => isTargetDue(target, nowMs))
}

function isProjectStillActive(projectId: number): boolean {
  try {
    const project = getProjectById(projectId)
    return project.archivedAt === null
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 404) {
      return false
    }
    throw err
  }
}

export async function executeDependencySchedulerTick(
  options: DependencySchedulerTickOptions = {},
): Promise<DependencySchedulerTickResult> {
  if (isTickInFlight) {
    logger.warn('Dependency scheduler tick skipped: previous tick still in-flight (overlap)')
    return { skipped: true, scannedTargetIds: [] }
  }

  isTickInFlight = true
  const now = options.now ?? new Date()
  const scanRunner = options.scanRunner ?? ((id, trigger) => runDependencyScan(id, trigger))
  const scannedTargetIds: number[] = []

  try {
    reconcileStaleDependencyScans({ nowMs: now.getTime() })
    const dueTargets = listDueTargets(now)

    for (const target of dueTargets) {
      if (!isProjectStillActive(target.project_id)) {
        logger.debug(
          `Dependency scheduler skipped target ${target.id}: parent project ${target.project_id} is archived or deleted`,
        )
        continue
      }

      try {
        await scanRunner(target.id, 'scheduled')
        scannedTargetIds.push(target.id)
      } catch (err) {
        if (err instanceof AppError && err.statusCode === 409) {
          logger.debug(`Dependency scheduler skipped target ${target.id}: scan already in flight`)
        } else {
          logger.error(`Dependency scheduler scan failed for target ${target.id}`, { error: err })
        }
      }
    }

    return { skipped: false, scannedTargetIds }
  } finally {
    isTickInFlight = false
  }
}
