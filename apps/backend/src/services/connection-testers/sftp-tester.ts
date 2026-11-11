import { Client } from 'ssh2'
import type { ConnectConfig } from 'ssh2'
import type { StorageTargetResponse } from '../../types/index.js'
import type { TestResult } from './index.js'

export function testSftpConnection(target: StorageTargetResponse): Promise<TestResult> {
  const host = target.sftp_host
  const port = target.sftp_port || 22
  const username = target.sftp_username
  const path = target.sftp_path

  if (!host) {
    return Promise.resolve({ success: false, error: 'SFTP: Host is required' })
  }
  if (!username) {
    return Promise.resolve({ success: false, error: 'SFTP: Username is required' })
  }
  if (!path) {
    return Promise.resolve({ success: false, error: 'SFTP: Path is required' })
  }

  return new Promise<TestResult>((resolve) => {
    const client = new Client()
    let resolved = false

    const cleanupAndResolve = (result: TestResult) => {
      if (resolved) return
      resolved = true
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

    const connectConfig: ConnectConfig = {
      host,
      port,
      username,
      readyTimeout: 10000,
      hostVerifier: () => true,
    }

    if (target.sftp_password) {
      connectConfig.password = target.sftp_password
    } else if (target.sftp_private_key) {
      connectConfig.privateKey = target.sftp_private_key
    }

    try {
      client.connect(connectConfig)
    } catch (err: unknown) {
      const error = err as Error
      cleanupAndResolve({ success: false, error: `SFTP: ${error.message || String(err)}` })
    }
  })
}
