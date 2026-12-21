// Public Facade for Dependencies Domain Module
export { dependenciesRouter } from './dependencies.routes.js'
export { gitCredentialsRouter } from './git-credentials.routes.js'
export * from './dependencies.schemas.js'
export {
  listTargetsByProject,
  getTargetById,
  createTarget,
  updateTarget,
  deleteTarget,
} from './dependency-targets.store.js'
export { getTargetSnapshot } from './dependency-snapshot.store.js'
export {
  getDependenciesSummariesByProjectIds,
  listGlobalDependencyTargets,
} from './dependency-summary.store.js'
export { runDependencyScan, type ScanOptions } from './scanner.service.js'
export {
  executeDependencySchedulerTick,
  resetDependencySchedulerState,
  type DependencySchedulerTickOptions,
  type DependencySchedulerTickResult,
} from './dependency-scheduler.service.js'
export { resolveAndValidateLocalPath } from './local-path.js'
export {
  fetchGitSource,
  getSparseCheckoutPatterns,
  validateGitRepoUrl,
  validateGitRepoUrlNotSSRF,
  validateGitSubpath,
  type GitSourceCredentials,
  type GitSourceFetcher,
  type GitSourceFetchRequest,
  type GitSourceFetchResult,
} from './git-source-fetcher.js'
export * from './git-credentials.schemas.js'
export {
  listGitCredentials,
  getGitCredentialById,
  getDecryptedGitCredentialToken,
  createGitCredential,
  updateGitCredential,
  deleteGitCredential,
} from './git-credentials.store.js'
