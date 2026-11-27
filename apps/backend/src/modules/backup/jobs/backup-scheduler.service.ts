import { db } from '../../../db.js'
import { cronMatches } from '../../../utils/cron.js'
import { logger } from '../../../utils/logger.js'
import { emitVerificationFailedAlert } from '../alerts/backup-alert-emitters.js'
import { evaluateOverdueBackupAlerts } from '../alerts/backup-overdue-alerts.service.js'
import { triggerProjectBackup } from './backup-jobs.trigger.js'
import { sweepExpiredJobsAndCleanup } from './backup-jobs-lifecycle.service.js'
import { scheduleVerification } from './backup-verification.service.js'

const PROJECT_CONCURRENCY_LIMIT = 5

interface SchedulableProject {
  id: number
  name: string
  key: string
  url: string | null
  trigger_token_encrypted: string | null
  backup_schedule: string | null
  default_storage_target_id: number | null
  verification_schedule: string | null
}

function listSchedulableProjects(): SchedulableProject[] {
  return db
    .prepare(
      `
      SELECT id, name, key, url, trigger_token_encrypted, backup_schedule,
             default_storage_target_id, verification_schedule
      FROM projects
      WHERE archived_at IS NULL
        AND (backup_schedule IS NOT NULL OR verification_schedule IS NOT NULL)
    `,
    )
    .all() as SchedulableProject[]
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return
  let nextIndex = 0
  const workerCount = Math.min(limit, items.length)
  const workers = Array.from({ length: workerCount }, async () => {
    while (nextIndex < items.length) {
      const current = nextIndex++
      await Promise.allSettled([fn(items[current])])
    }
  })
  await Promise.allSettled(workers)
}

/**
 * Executes a backup scheduler tick across the supplied catch-up minutes:
 * sweeps expired jobs, triggers matching Backup Schedules at most once per Project,
 * and evaluates Overdue Backup alerts.
 */
export async function executeBackupSchedulerTick(
  minutes: Date[],
  now: Date = new Date(),
): Promise<void> {
  const triggeredProjectIds = new Set<number>()

  for (const minute of minutes) {
    await sweepExpiredJobsAndCleanup()
    const projects = listSchedulableProjects()

    await runWithConcurrency(projects, PROJECT_CONCURRENCY_LIMIT, async (project) => {
      if (triggeredProjectIds.has(project.id)) return
      if (!project.backup_schedule || !project.url || !project.trigger_token_encrypted) return

      try {
        if (cronMatches(project.backup_schedule, minute)) {
          triggeredProjectIds.add(project.id)
          const job = await triggerProjectBackup(project.id, { mode: 'scheduled' })
          logger.info(
            'Scheduled backup for project %s (%d): job %s status %s',
            project.name,
            project.id,
            job.id,
            job.status,
          )
        }
      } catch (err) {
        logger.error(
          'Failed to schedule backup for project %s (%d): %s',
          project.name,
          project.id,
          err,
        )
      }
    })
  }

  evaluateOverdueBackupAlerts(now)
}

/**
 * Executes a verification scheduler tick: evaluates Verification Schedules
 * and emits a Backup Alert when all checked jobs fail.
 */
export async function executeBackupVerificationTick(now: Date = new Date()): Promise<void> {
  const projects = listSchedulableProjects()

  await runWithConcurrency(projects, PROJECT_CONCURRENCY_LIMIT, async (project) => {
    if (!project.verification_schedule) return

    try {
      if (cronMatches(project.verification_schedule, now)) {
        const verifications = await scheduleVerification(project.id)
        if (verifications.length > 0 && verifications.every((v) => v.status === 'failed')) {
          emitVerificationFailedAlert({
            project: { id: project.id, name: project.name, key: project.key },
            totalChecked: verifications.length,
            failedCount: verifications.length,
            passedCount: 0,
            triggerSource: 'scheduled',
            jobIds: verifications.map((v) => v.backup_job_id),
          })
        }
        logger.info(
          'Scheduled verification for project %s (%d): %d files checked',
          project.name,
          project.id,
          verifications.length,
        )
      }
    } catch (err) {
      logger.error(
        'Failed to schedule verification for project %s (%d): %s',
        project.name,
        project.id,
        err,
      )
    }
  })
}
