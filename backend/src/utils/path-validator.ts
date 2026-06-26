import { resolve, relative, isAbsolute, normalize } from 'node:path'
import { AppError } from './app-error.js'

/**
 * Safely resolves the target path relative to the base path,
 * and validates that the resolved path is strictly within the base path.
 * Throws a 400 AppError if path traversal is detected.
 */
export function safeJoin(basePath: string, relativePath: string): string {
  // Resolve base and target paths to absolute paths
  const absoluteBase = resolve(basePath)
  const absoluteTarget = resolve(absoluteBase, relativePath)

  // Determine the relative path from base to target
  const relativePathFromBase = relative(absoluteBase, absoluteTarget)

  // If relative path starts with '..' or is absolute, it has escaped the base directory
  const isOutside = relativePathFromBase.startsWith('..') || isAbsolute(relativePathFromBase)

  if (isOutside) {
    throw new AppError('Path traversal detected: Path escapes the base directory', 400)
  }

  return absoluteTarget
}

/**
 * Validates a virtual/remote key or path (such as in S3 or SFTP targets) to ensure
 * it doesn't traverse outside of the base path (if configured) or contain traversal patterns.
 */
export function validateRelativePath(relativePath: string): void {
  // Normalize the relative path to resolve relative segments
  const normalized = normalize(relativePath)

  // Reject paths that contain traversal sequences (e.g. starting with '..' or containing '/../')
  if (
    normalized.startsWith('..') ||
    normalized.split('/').includes('..') ||
    isAbsolute(normalized)
  ) {
    throw new AppError('Path traversal detected: Path contains traversal sequences', 400)
  }
}
