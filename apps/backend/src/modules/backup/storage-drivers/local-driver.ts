import { createHash } from 'node:crypto'
import { access, realpath, stat } from 'node:fs/promises'
import { constants, createReadStream } from 'node:fs'
import { sep } from 'node:path'
import { safeJoin, validateRelativePath } from '../../../utils/path-validator.js'
import { AppError } from '../../../utils/app-error.js'
import type { StorageTargetResponse } from '../storage-targets/storage-targets.schemas.js'
import type {
  FileStats,
  FileStreamResult,
  StatOptions,
  StorageDriver,
  TestResult,
} from './types.js'

export class LocalStorageDriver implements StorageDriver {
  constructor(private readonly target: StorageTargetResponse) {}

  async test(): Promise<TestResult> {
    const path = this.target.local_path
    if (!path) {
      return { success: false, error: 'Local: path is required' }
    }

    let timeoutId: NodeJS.Timeout | undefined
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error('connection timeout'))
      }, 5000)
    })

    try {
      await Promise.race([access(path, constants.W_OK), timeoutPromise])
      return { success: true, message: `Connected to local path '${path}'` }
    } catch (err: unknown) {
      const error = err as NodeJS.ErrnoException
      if (error.code === 'ENOENT') {
        return { success: false, error: `Local: path '${path}' does not exist` }
      }
      if (error.code === 'EACCES') {
        return { success: false, error: `Local: path '${path}' is not writable` }
      }
      return { success: false, error: `Local: ${error.message || String(err)}` }
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId)
      }
    }
  }

  private async resolveRealPath(basePath: string, filePath: string): Promise<string> {
    validateRelativePath(filePath)
    const resolvedPath = safeJoin(basePath, filePath)
    const [realBase, realFile] = await Promise.all([realpath(basePath), realpath(resolvedPath)])
    if (realFile !== realBase && !realFile.startsWith(realBase + sep)) {
      throw new AppError('Path escapes storage target base directory', 403)
    }
    return realFile
  }

  async stat(filePath: string, options?: StatOptions): Promise<FileStats> {
    const basePath = this.target.local_path
    if (!basePath) {
      throw new AppError('Local storage path is not configured', 400)
    }
    const realFile = await this.resolveRealPath(basePath, filePath)
    const fileStats = await stat(realFile)
    if (!options?.computeSha256) {
      return { size: fileStats.size }
    }
    const sha256 = await new Promise<string>((resolve, reject) => {
      const hash = createHash('sha256')
      const stream = createReadStream(realFile)
      stream.on('data', (chunk) => hash.update(chunk))
      stream.on('end', () => resolve(hash.digest('hex')))
      stream.on('error', reject)
    })
    return { size: fileStats.size, sha256 }
  }

  async openStream(filePath: string): Promise<FileStreamResult> {
    const basePath = this.target.local_path
    if (!basePath) {
      throw new AppError('Local storage path is not configured', 400)
    }
    const realFile = await this.resolveRealPath(basePath, filePath)
    const stream = createReadStream(realFile)
    return {
      stream,
      contentType: 'application/octet-stream',
    }
  }
}
