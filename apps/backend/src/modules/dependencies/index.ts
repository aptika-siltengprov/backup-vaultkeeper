// Public Facade for Dependencies Domain Module
export { dependenciesRouter } from './dependencies.routes.js'
export * from './dependencies.schemas.js'
export {
  listTargetsByProject,
  getTargetById,
  createTarget,
  updateTarget,
  deleteTarget,
  getTargetSnapshot,
} from './dependencies.store.js'
export { runDependencyScan, type ScanOptions } from './scanner.service.js'
export { resolveAndValidateLocalPath } from './local-path.js'
