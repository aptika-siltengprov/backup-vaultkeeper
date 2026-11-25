// Public facade for backup domain
export { backupKeysRouter, globalBackupKeysRouter } from './backup-keys/backup-keys.routes.js'
export {
  createBackupKey,
  listBackupKeysByProject,
  listAllBackupKeys,
  revokeBackupKey,
  authenticateBackupKey,
} from './backup-keys/backup-keys.store.js'
export { requireBackupKey } from './backup-keys/require-backup-key.js'
export * from './backup-keys/backup-keys.schemas.js'
export { storageTargetsRouter } from './storage-targets/storage-targets.routes.js'
export { backupJobsRouter } from './jobs/backup-jobs.routes.js'
export { isBackupClientPath } from './jobs/backup-client-auth.js'
export { projectTriggerRouter } from './jobs/project-trigger.routes.js'
export { backupDashboardRouter } from './dashboard/backup-dashboard.routes.js'
export { rejectInFlightJobsForProject } from './jobs/backup-jobs.store.js'
export {
  triggerBackup,
  triggerProjectBackup,
  type TriggerBackupOpts,
} from './jobs/backup-jobs.trigger.js'
export {
  getBackupSummariesByProjectIds,
  type BackupProjectSummary,
} from './jobs/backup-summary.store.js'
export { listSchedulableProjects, type SchedulableProject } from './jobs/backup-scheduler.store.js'
export { sendTrigger, type TriggerResult } from './apps/trigger-sender.js'
export { scheduleVerification, verifyBackupFile } from './jobs/backup-verification.service.js'
export { getBackupFileStream } from './jobs/backup-download.service.js'
export { getLogoUploadDir } from './apps/logo-store.js'
export {
  listStorageTargets,
  getStorageTargetById,
  getStorageTargetWithSecrets,
  createStorageTarget,
  updateStorageTarget,
  deleteStorageTarget,
  testStorageTargetConnection,
} from './storage-targets/storage-targets.store.js'
export { maskSecret, applyTypeConditionalMasks } from './storage-targets/storage-targets.domain.js'
export {
  getJobById,
  listBackupJobsForApp,
  createJob,
  hasActiveJob,
} from './jobs/backup-jobs.store.js'
export { sweepExpiredJobs } from './jobs/backup-jobs.store.js'
export {
  abortOpenMultipartUploadForJob,
  sweepExpiredJobsAndCleanup,
} from './jobs/backup-multipart-cleanup.js'
export {
  cancelJob,
  markInProgress,
  reportResult,
  startSelfBackup,
} from './jobs/backup-jobs-lifecycle.service.js'
export { getDashboardStats } from './dashboard/backup-dashboard.store.js'
export { sendBackupAlert } from './alerts/backup-alert.service.js'
export {
  emitBackupJobFailedAlert,
  emitScheduledTriggerRejectedAlert,
  emitVerificationFailedAlert,
  emitBackupOverdueAlert,
} from './alerts/backup-alert-emitters.js'
export {
  evaluateOverdueBackupAlerts,
  clearOverdueAlertState,
} from './alerts/backup-overdue-alerts.service.js'

export * from './storage-targets/storage-targets.schemas.js'
export * from './jobs/backup-jobs.schemas.js'
export * from './jobs/backup-file-verifications.schemas.js'
export * from './dashboard/backup-dashboard.schemas.js'
export * from './storage-drivers/index.js'
