// Public facade for backup domain
export { appsRouter } from './apps/apps.routes.js'
export { appKeysRouter, globalAppKeysRouter } from './app-keys/app-keys.routes.js'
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
export { projectTriggerRouter } from './jobs/project-trigger.routes.js'
export { backupDashboardRouter } from './dashboard/backup-dashboard.routes.js'
export { rejectInFlightJobsForProject } from './jobs/backup-jobs.store.js'

export { requireAppKey } from './app-keys/require-app-key.js'
export {
  triggerBackup,
  triggerProjectBackup,
  type TriggerBackupOpts,
} from './jobs/backup-jobs.trigger.js'
export { listSchedulableProjects, type SchedulableProject } from './jobs/backup-scheduler.store.js'
export { sendTrigger, type TriggerResult } from './apps/trigger-sender.js'
export { scheduleVerification, verifyBackupFile } from './jobs/backup-verification.service.js'
export { getBackupFileStream } from './jobs/backup-download.service.js'
export {
  listSchedulableApps,
  listApps,
  getAppById,
  createApp,
  updateApp,
  deleteApp,
  listAllTags,
  getDecryptedTriggerToken,
  regenerateTriggerToken,
} from './apps/apps.store.js'
export { validateAppInput } from './apps/apps.domain.js'
export { getLogoUploadDir } from './apps/logo-store.js'
export {
  createAppKey,
  listKeysByApp,
  listAllKeys,
  revokeKey,
  revokeAllKeysForApp,
  authenticateAppKey,
} from './app-keys/app-keys.store.js'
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
  cancelJob,
  markInProgress,
  reportResult,
  selfReport,
  hasActiveJob,
} from './jobs/backup-jobs.store.js'
export { getDashboardStats } from './dashboard/backup-dashboard.store.js'

export * from './apps/apps.schemas.js'
export * from './app-keys/app-keys.schemas.js'
export * from './storage-targets/storage-targets.schemas.js'
export * from './jobs/backup-jobs.schemas.js'
export * from './jobs/backup-file-verifications.schemas.js'
export * from './dashboard/backup-dashboard.schemas.js'
export * from './storage-drivers/index.js'
