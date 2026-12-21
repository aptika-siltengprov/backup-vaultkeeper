// Public Facade for Dependencies Domain Module
export { dependenciesRouter } from './dependencies.routes.js'
export * from './dependencies.schemas.js'
export {
  listTargetsByProject,
  getTargetById,
  createTarget,
  updateTarget,
  deleteTarget,
} from './dependency-targets.store.js'
export { getTargetSnapshot } from './dependency-snapshot.store.js'
export { runDependencyScan, type ScanOptions } from './scanner.service.js'
export { resolveAndValidateLocalPath } from './local-path.js'
