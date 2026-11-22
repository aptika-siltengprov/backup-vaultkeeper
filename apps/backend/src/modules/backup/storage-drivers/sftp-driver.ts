// Exception (splitting-rubric): single cohesive SFTP/SSH adapter; splitting leaks ssh2 lifecycle.
import { Client } from 'ssh2'
import type { ConnectConfig, SFTPWrapper, Stats } from 'ssh2'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { validateRelativePath } from '../../../utils/path-validator.js'
import { AppError } from '../../../utils/app-error.js'
import type { StorageTargetResponse } from '../storage-targets/storage-targets.schemas.js'
import {
  StorageArtifactNotFoundError,
  StorageInfrastructureError,
  type FileStats,
  type FileStreamResult,
  type StorageDriver,
  type TestResult,
} from './types.js'

export class SftpStorageDriver implements StorageDriver {
  constructor(private readonly target: StorageTargetResponse) {}

  private getConnectConfig(): ConnectConfig {
    const host = this.target.sftp_host
    const port = this.target.sftp_port || 22
    const username = this.target.sftp_username

    if (!host) {
      throw new AppError('SFTP: Host is required', 400)
    }
    if (!username) {
      throw new AppError('SFTP: Username is required', 400)
    }

    const connectConfig: ConnectConfig = {
      host,
      port,
      username,
      readyTimeout: 10000,
      hostVerifier: () => true, // ADR-0010
    }

    if (this.target.sftp_password) {
      connectConfig.password = this.target.sftp_password
    } else if (this.target.sftp_private_key) {
      connectConfig.privateKey = this.target.sftp_private_key
    }

    return connectConfig
  }

  private resolveRemotePath(filePath: string): string {
    validateRelativePath(filePath)
    const basePath = this.target.sftp_path || ''
    return basePath ? join(basePath, filePath) : filePath
  }

  async test(): Promise<TestResult> {
    const host = this.target.sftp_host
    const port = this.target.sftp_port || 22
    const username = this.target.sftp_username
    const path = this.target.sftp_path

    if (!host) {
      return { success: false, error: 'SFTP: Host is required' }
    }
    if (!username) {
      return { success: false, error: 'SFTP: Username is required' }
    }
    if (!path) {
      return { success: false, error: 'SFTP: Path is required' }
    }

    let connectConfig: ConnectConfig
    try {
      connectConfig = this.getConnectConfig()
    } catch (err) {
      return { success: false, error: (err as Error).message }
    }

    return new Promise<TestResult>((resolve) => {
      const client = new Client()
      let settled = false

      const cleanupAndResolve = (result: TestResult) => {
        if (settled) return
        settled = true
        try {
          client.end()
        } catch {
          // ignore
        }
        resolve(result)
      }

      client.on('ready', () => {
        client.sftp((err, sftp) => {
          if (err) {
            cleanupAndResolve({ success: false, error: `SFTP: ${err.message}` })
            return
          }

          sftp.stat(path, (statErr) => {
            if (statErr) {
              cleanupAndResolve({ success: false, error: `SFTP: ${statErr.message}` })
            } else {
              cleanupAndResolve({
                success: true,
                message: `Connected to SFTP path '${path}' on ${host}:${port}`,
              })
            }
          })
        })
      })

      client.on('error', (err: Error) => {
        cleanupAndResolve({ success: false, error: `SFTP: ${err.message || String(err)}` })
      })

      client.on('timeout', () => {
        cleanupAndResolve({ success: false, error: 'SFTP: connection timeout' })
      })

      try {
        client.connect(connectConfig)
      } catch (err: unknown) {
        cleanupAndResolve({
          success: false,
          error: `SFTP: ${(err as Error).message || String(err)}`,
        })
      }
    })
  }

  async stat(filePath: string): Promise<FileStats> {
    const remotePath = this.resolveRemotePath(filePath)
    const connectConfig = this.getConnectConfig()

    return new Promise<FileStats>((resolve, reject) => {
      const client = new Client()
      let settled = false

      const cleanupAndReject = (err: Error) => {
        if (settled) return
        settled = true
        try {
          client.end()
        } catch {
          // ignore
        }
        reject(err)
      }

      client.on('ready', () => {
        client.sftp((err: Error | undefined, sftp: SFTPWrapper) => {
          if (err) {
            cleanupAndReject(err)
            return
          }
          sftp.stat(remotePath, (statErr: Error | undefined, stats: Stats) => {
            try {
              client.end()
            } catch {
              // ignore
            }
            if (statErr) {
              const sftpCode = (statErr as { code?: number }).code
              if (sftpCode === 2) {
                cleanupAndReject(
                  new StorageArtifactNotFoundError(statErr.message || 'SFTP file not found', {
                    cause: statErr,
                  }),
                )
              } else {
                cleanupAndReject(
                  new StorageInfrastructureError(statErr.message || 'SFTP stat failed', {
                    cause: statErr,
                  }),
                )
              }
            } else {
              settled = true
              resolve({ size: stats.size })
            }
          })
        })
      })

      client.on('error', (err: Error) => {
        cleanupAndReject(new StorageInfrastructureError(err.message, { cause: err }))
      })

      client.on('timeout', () => {
        cleanupAndReject(new StorageInfrastructureError('SFTP connection timeout'))
      })

      try {
        client.connect(connectConfig)
      } catch (err) {
        cleanupAndReject(
          new StorageInfrastructureError(err instanceof Error ? err.message : String(err), {
            cause: err,
          }),
        )
      }
    })
  }

  async openStream(filePath: string): Promise<FileStreamResult> {
    const remotePath = this.resolveRemotePath(filePath)
    const connectConfig = this.getConnectConfig()

    return new Promise<FileStreamResult>((resolve, reject) => {
      const client = new Client()
      const passThrough = new PassThrough()
      let settled = false

      const cleanupAndReject = (err: Error) => {
        if (!settled) {
          settled = true
          try {
            client.end()
          } catch {
            // ignore
          }
          passThrough.destroy(err)
          reject(err)
        }
      }

      client.on('ready', () => {
        client.sftp((err: Error | undefined, sftp: SFTPWrapper) => {
          if (err) {
            cleanupAndReject(err)
            return
          }

          const readStream = sftp.createReadStream(remotePath)

          readStream.on('error', (streamErr: Error) => {
            try {
              client.end()
            } catch {
              // ignore
            }
            passThrough.destroy(streamErr)
            cleanupAndReject(streamErr)
          })

          readStream.on('end', () => {
            try {
              client.end()
            } catch {
              // ignore
            }
          })

          passThrough.on('close', () => {
            try {
              client.end()
            } catch {
              // ignore
            }
          })

          readStream.pipe(passThrough)
          settled = true
          resolve({
            stream: passThrough,
            contentType: 'application/octet-stream',
          })
        })
      })

      client.on('error', (err: Error) => {
        cleanupAndReject(err)
      })

      client.on('timeout', () => {
        cleanupAndReject(new Error('SFTP connection timeout'))
      })

      try {
        client.connect(connectConfig)
      } catch (err) {
        cleanupAndReject(err as Error)
      }
    })
  }
}
