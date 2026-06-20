import { describe, expect, it, vi, beforeEach } from 'vitest'
import type { StorageTargetResponse } from '../../types/index.js'

import type { ConnectConfig } from 'ssh2'

// Variables referenced inside vi.mock factory must start with 'mock'
const mockState = {
  shouldConnectFail: false,
  shouldSftpFail: false,
  shouldStatFail: false,
  connectError: new Error('connect ECONNREFUSED'),
  sftpError: new Error('SFTP session failed'),
  statError: new Error('No such file'),
  statResult: { size: 123 },
}

let mockLastConnectConfig: ConnectConfig | null = null

vi.mock('ssh2', async () => {
  const { EventEmitter } = await import('node:events')

  class MockClient extends EventEmitter {
    connect(config: ConnectConfig) {
      mockLastConnectConfig = config
      process.nextTick(() => {
        if (mockState.shouldConnectFail) {
          this.emit('error', mockState.connectError)
        } else {
          this.emit('ready')
        }
      })
    }

    sftp(
      callback: (
        err: Error | null,
        sftp: {
          stat: (_path: string, statCallback: (err: Error | null, stats?: unknown) => void) => void
        } | null,
      ) => void,
    ) {
      process.nextTick(() => {
        if (mockState.shouldSftpFail) {
          callback(mockState.sftpError, null)
        } else {
          const mockSftp = {
            stat: (_path: string, statCallback: (err: Error | null, stats?: unknown) => void) => {
              process.nextTick(() => {
                if (mockState.shouldStatFail) {
                  statCallback(mockState.statError)
                } else {
                  statCallback(null, mockState.statResult)
                }
              })
            },
          }
          callback(null, mockSftp)
        }
      })
    }

    end() {
      // Mock end
    }
  }

  return {
    Client: MockClient,
  }
})

// Import testSftpConnection after mocking
import { testSftpConnection } from './sftp-tester.js'

describe('testSftpConnection', () => {
  beforeEach(() => {
    mockState.shouldConnectFail = false
    mockState.shouldSftpFail = false
    mockState.shouldStatFail = false
    mockLastConnectConfig = null
    vi.restoreAllMocks()
  })

  const baseTarget: StorageTargetResponse = {
    id: 2,
    name: 'Test SFTP',
    type: 'sftp',
    status: 'active',
    description: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    deleted_at: null,
    sftp_host: '127.0.0.1',
    sftp_port: 22,
    sftp_username: 'test-user',
    sftp_password: 'test-password',
    sftp_private_key: null,
    sftp_path: '/home/test-user/backups',
    local_path: null,
    s3_endpoint: null,
    s3_region: null,
    s3_bucket: null,
    s3_access_key: null,
    s3_secret_key: null,
    s3_path: null,
  }

  it('returns success: true when SFTP connection and stat succeeds', async () => {
    const result = await testSftpConnection(baseTarget)
    expect(result).toEqual({
      success: true,
      message: "Connected to SFTP path '/home/test-user/backups' on 127.0.0.1:22",
    })
    expect(mockLastConnectConfig).toBeDefined()
    expect(mockLastConnectConfig!.password).toBe('test-password')
    expect(mockLastConnectConfig!.privateKey).toBeUndefined()
  })

  it('supports private key authentication if no password is set', async () => {
    const targetWithKey = {
      ...baseTarget,
      sftp_password: null,
      sftp_private_key: 'pem-key-data',
    }
    const result = await testSftpConnection(targetWithKey)
    expect(result.success).toBe(true)
    expect(mockLastConnectConfig!.password).toBeUndefined()
    expect(mockLastConnectConfig!.privateKey).toBe('pem-key-data')
  })

  it('prefers password authentication when both are set', async () => {
    const targetWithBoth = {
      ...baseTarget,
      sftp_password: 'test-password',
      sftp_private_key: 'pem-key-data',
    }
    const result = await testSftpConnection(targetWithBoth)
    expect(result.success).toBe(true)
    expect(mockLastConnectConfig!.password).toBe('test-password')
    expect(mockLastConnectConfig!.privateKey).toBeUndefined()
  })

  it('returns success: false when connection fails', async () => {
    mockState.shouldConnectFail = true
    const result = await testSftpConnection(baseTarget)
    expect(result).toEqual({
      success: false,
      error: 'SFTP: connect ECONNREFUSED',
    })
  })

  it('returns success: false when SFTP subsystem fails', async () => {
    mockState.shouldSftpFail = true
    const result = await testSftpConnection(baseTarget)
    expect(result).toEqual({
      success: false,
      error: 'SFTP: SFTP session failed',
    })
  })

  it('returns success: false when stat fails (e.g. path does not exist)', async () => {
    mockState.shouldStatFail = true
    mockState.statError = new Error('No such file')
    const result = await testSftpConnection(baseTarget)
    expect(result).toEqual({
      success: false,
      error: 'SFTP: No such file',
    })
  })

  it('returns error when host is missing', async () => {
    const target = { ...baseTarget, sftp_host: null }
    const result = await testSftpConnection(target)
    expect(result).toEqual({
      success: false,
      error: 'SFTP: Host is required',
    })
  })

  it('returns error when username is missing', async () => {
    const target = { ...baseTarget, sftp_username: null }
    const result = await testSftpConnection(target)
    expect(result).toEqual({
      success: false,
      error: 'SFTP: Username is required',
    })
  })

  it('returns error when path is missing', async () => {
    const target = { ...baseTarget, sftp_path: null }
    const result = await testSftpConnection(target)
    expect(result).toEqual({
      success: false,
      error: 'SFTP: Path is required',
    })
  })
})
