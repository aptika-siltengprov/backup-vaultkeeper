import fs from 'node:fs'
import path from 'node:path'

export const MAX_MANIFEST_FILE_BYTES = 10 * 1024 * 1024 // 10 MiB

export interface ReadRegularFileOptions {
  maxBytes?: number
}

export function isOutsideRoot(root: string, target: string): boolean {
  const rel = path.relative(root, target)
  return rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)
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
