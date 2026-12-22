// Public Facade for Dependencies Domain Module
export { dependenciesRouter } from './dependencies.routes.js'
export { gitCredentialsRouter } from './git-credentials.routes.js'
export type { DependenciesProjectSummary } from './dependencies.schemas.js'
export {
  createEmptyProjectSummary,
  getDependenciesSummariesByProjectIds,
} from './dependency-summary.store.js'
export { executeDependencySchedulerTick } from './dependency-scheduler.service.js'
export { reconcileStaleDependencyScans } from './dependency-scans.store.js'
export { abortActiveDependencyScans } from './scanner.service.js'
