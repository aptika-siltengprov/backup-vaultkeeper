import fs from 'node:fs'
import path from 'node:path'
import { AppError } from '../../utils/app-error.js'
import { safeJoin } from '../../utils/path-validator.js'

export const MAX_MANIFEST_FILE_BYTES = 10 * 1024 * 1024 // 10 MiB

export interface ReadRegularFileOptions {
  maxBytes?: number
}

export function isOutsideRoot(root: string, target: string): boolean {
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

function readFdWithCap(fd: number, maxBytes: number, displayName: string): string {
  const chunks: Buffer[] = []
  let total = 0
  const chunkSize = 64 * 1024

  while (true) {
    const remaining = maxBytes - total + 1
    const buf = Buffer.alloc(Math.min(chunkSize, remaining))
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, null)
    if (bytesRead === 0) break
    total += bytesRead
    if (total > maxBytes) {
      throw new Error(
        `Manifest file ${displayName} exceeds maximum allowed size (${maxBytes} bytes)`,
      )
    }
    chunks.push(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead))
  }

  return Buffer.concat(chunks).toString('utf8')
}

/**
 * Reads a regular UTF-8 file strictly contained within `rootDir`, defending against
 * symlink attacks (`O_NOFOLLOW` + `realpathSync` containment), non-regular files
 * (directories/FIFOs/devices), and oversized payloads.
 * Error messages use only the basename/relative name — never host or container realpaths.
 */
export function readRegularFileWithinRoot(
  rootDir: string,
  filePath: string,
  options: ReadRegularFileOptions = {},
): string {
  const maxBytes = options.maxBytes ?? MAX_MANIFEST_FILE_BYTES
  const resolvedRoot = path.resolve(rootDir)
  const resolvedFile = path.resolve(filePath)
  const displayName = path.basename(resolvedFile) || 'file'

  if (isOutsideRoot(resolvedRoot, resolvedFile)) {
    throw new Error(`File ${displayName} resolves outside the allowed target directory`)
  }

  const openFlags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0)
  let fd: number
  try {
    fd = fs.openSync(resolvedFile, openFlags)
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code
    if (code === 'ELOOP') {
      throw new Error(`Refusing to read symlinked file: ${displayName}`, { cause: err })
    }
    throw err
  }

  try {
    const stat = fs.fstatSync(fd)
    if (!stat.isFile()) {
      throw new Error(`Refusing to read non-regular file: ${displayName}`)
    }
    if (stat.size > maxBytes) {
      throw new Error(
        `Manifest file ${displayName} exceeds maximum allowed size (${maxBytes} bytes)`,
      )
    }

    const realRoot = fs.realpathSync(resolvedRoot)
    const realFile = fs.realpathSync(resolvedFile)
    if (isOutsideRoot(realRoot, realFile)) {
      throw new Error(
        `File ${displayName} resolves via symlink outside the allowed target directory`,
      )
    }

    return readFdWithCap(fd, maxBytes, displayName)
  } finally {
    fs.closeSync(fd)
  }
}

/**
 * Same containment guarantees as `readRegularFileWithinRoot`, returning `null`
 * when the file does not exist (`ENOENT`). Symlink errors (`ELOOP`), escapes,
 * non-regular files, and size overflows still throw.
 */
export function tryReadRegularFileWithinRoot(
  rootDir: string,
  filePath: string,
  options: ReadRegularFileOptions = {},
): string | null {
  try {
    return readRegularFileWithinRoot(rootDir, filePath, options)
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code
    if (code === 'ENOENT') {
      return null
    }
    throw err
  }
}
