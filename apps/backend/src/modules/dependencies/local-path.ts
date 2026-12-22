import fs from 'node:fs'
import path from 'node:path'
import { AppError } from '../../utils/app-error.js'
import { safeJoin } from '../../utils/path-validator.js'

function isOutsideRoot(root: string, target: string): boolean {
  const rel = path.relative(root, target)
  return rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)
}

/**
 * Validates that a local-path Dependency Target (plus optional monorepo subpath)
 * resolves strictly inside one of the operator-configured DEPENDENCY_LOCAL_ROOTS.
 * Uses `safeJoin` for lexical containment and `realpathSync` when directories exist
 * to prevent symlink escapes.
 */
export function resolveAndValidateLocalPath(
  localPath: string,
  subpath: string | null | undefined,
  allowedRoots: string[],
): string {
  if (allowedRoots.length === 0) {
    throw new AppError(
      'Local-path dependency targets are disabled because DEPENDENCY_LOCAL_ROOTS is not configured',
      400,
    )
  }

  if (localPath.includes('\0') || (subpath && subpath.includes('\0'))) {
    throw new AppError('Local path and subpath must not contain NUL bytes', 400)
  }

  const trimmedPath = localPath.trim()
  if (!trimmedPath || !path.isAbsolute(trimmedPath)) {
    throw new AppError('Local path must be an absolute path inside DEPENDENCY_LOCAL_ROOTS', 400)
  }

  const trimmedSubpath = subpath?.trim() || null
  if (trimmedSubpath && path.isAbsolute(trimmedSubpath)) {
    throw new AppError('Subpath must be a relative path within the local target directory', 400)
  }

  const resolvedInput = path.resolve(trimmedPath)
  let matchedRoot: string | null = null
  let resolvedTarget: string | null = null

  for (const rawRoot of allowedRoots) {
    const absoluteRoot = path.resolve(rawRoot)
    if (isOutsideRoot(absoluteRoot, resolvedInput)) {
      continue
    }

    const relativeToRoot = path.relative(absoluteRoot, resolvedInput)
    const baseTarget = safeJoin(absoluteRoot, relativeToRoot || '.')
    const finalTarget = trimmedSubpath ? safeJoin(baseTarget, trimmedSubpath) : baseTarget

    // Re-check final target against allowed root to catch subpath traversal above baseTarget
    if (isOutsideRoot(absoluteRoot, finalTarget)) {
      continue
    }

    matchedRoot = absoluteRoot
    resolvedTarget = finalTarget
    break
  }

  if (!matchedRoot || !resolvedTarget) {
    throw new AppError('Local path escapes the configured DEPENDENCY_LOCAL_ROOTS allowlist', 400)
  }

  // Symlink escape defense when both root and target exist on disk
  if (fs.existsSync(matchedRoot) && fs.existsSync(resolvedTarget)) {
    const realRoot = fs.realpathSync(matchedRoot)
    const realTarget = fs.realpathSync(resolvedTarget)
    if (isOutsideRoot(realRoot, realTarget)) {
      throw new AppError(
        'Local path resolves via symlink outside the configured DEPENDENCY_LOCAL_ROOTS allowlist',
        400,
      )
    }
    return realTarget
  }

  return resolvedTarget
}
