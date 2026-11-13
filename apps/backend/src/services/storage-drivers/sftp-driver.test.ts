import { describe, expect, it, vi, beforeEach } from 'vitest'
import { createMockTarget } from './test-fixtures.js'
import { SftpStorageDriver } from './sftp-driver.js'
import type { ConnectConfig } from 'ssh2'
import { PassThrough } from 'node:stream'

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
let mockEndCalls = 0

vi.mock(import('ssh2'), async () => {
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
          createReadStream: (_path: string) => any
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
            createReadStream: (_path: string) => {
              const pt = new PassThrough()
              process.nextTick(() => {
                pt.write('sftp stream content')
                pt.end()
              })
              return pt
            },
          }
          callback(null, mockSftp)
        }
      })
    }

    end() {
      mockEndCalls++
    }
  }

  return {
    Client: MockClient,
  } as any
})

describe('SftpStorageDriver', () => {
  beforeEach(() => {
    mockState.shouldConnectFail = false
    mockState.shouldSftpFail = false
    mockState.shouldStatFail = false
    mockLastConnectConfig = null
    mockEndCalls = 0
    vi.restoreAllMocks()
  })

  const baseTarget = createMockTarget({
    name: 'Test SFTP',
    type: 'sftp',
    sftp_host: '127.0.0.1',
    sftp_port: 22,
    sftp_username: 'testuser',
    sftp_password: 'testpassword',
    sftp_path: '/remote/backups',
  })

  describe('test()', () => {
    it('returns success: true when SFTP connection succeeds with password', async () => {
      const driver = new SftpStorageDriver(baseTarget)
      const result = await driver.test()

      expect(result).toEqual({
        success: true,
        message: "Connected to SFTP path '/remote/backups' on 127.0.0.1:22",
      })
      expect(mockLastConnectConfig).toBeDefined()
      expect(mockLastConnectConfig?.password).toBe('testpassword')
      expect(mockLastConnectConfig?.privateKey).toBeUndefined()
      expect(mockEndCalls).toBeGreaterThan(0)
    })

    it('uses privateKey when password is null', async () => {
      const keyTarget = {
        ...baseTarget,
        sftp_password: null,
        sftp_private_key: 'my-private-key',
      }
      const driver = new SftpStorageDriver(keyTarget)
      const result = await driver.test()

      expect(result.success).toBe(true)
      expect(mockLastConnectConfig?.password).toBeUndefined()
      expect(mockLastConnectConfig?.privateKey).toBe('my-private-key')
    })

    it('returns success: false when client emits error event', async () => {
      mockState.shouldConnectFail = true
      const driver = new SftpStorageDriver(baseTarget)
      const result = await driver.test()

      expect(result).toEqual({
        success: false,
        error: 'SFTP: connect ECONNREFUSED',
      })
      expect(mockEndCalls).toBeGreaterThan(0)
    })

    it('returns error when host is missing', async () => {
      const driver = new SftpStorageDriver({ ...baseTarget, sftp_host: null })
      const result = await driver.test()
      expect(result).toEqual({
        success: false,
        error: 'SFTP: Host is required',
      })
    })

    it('returns error when username is missing', async () => {
      const driver = new SftpStorageDriver({ ...baseTarget, sftp_username: null })
      const result = await driver.test()
      expect(result).toEqual({
        success: false,
        error: 'SFTP: Username is required',
      })
    })

    it('returns error when path is missing', async () => {
      const driver = new SftpStorageDriver({ ...baseTarget, sftp_path: null })
      const result = await driver.test()
      expect(result).toEqual({
        success: false,
        error: 'SFTP: Path is required',
      })
    })
  })

  describe('stat()', () => {
    it('returns file stats and ends client', async () => {
      mockState.statResult = { size: 4096 }
      const driver = new SftpStorageDriver(baseTarget)
      const stats = await driver.stat('job-1.tar.gz')

      expect(stats).toEqual({ size: 4096 })
      expect(mockEndCalls).toBeGreaterThan(0)
    })

    it('rejects on stat error and ends client', async () => {
      mockState.shouldStatFail = true
      const driver = new SftpStorageDriver(baseTarget)

      await expect(driver.stat('missing.tar.gz')).rejects.toThrow('No such file')
      expect(mockEndCalls).toBeGreaterThan(0)
    })

    it('rejects path traversal', async () => {
      const driver = new SftpStorageDriver(baseTarget)
      await expect(driver.stat('../../etc/passwd')).rejects.toThrowError(/traversal/i)
    })
  })

  describe('openStream()', () => {
    it('pipes readable stream and ends client on close', async () => {
      const driver = new SftpStorageDriver(baseTarget)
      const result = await driver.openStream('job-1.tar.gz')

      expect(result.contentType).toBe('application/octet-stream')
      const chunks: Buffer[] = []
      for await (const chunk of result.stream) {
        chunks.push(Buffer.from(chunk))
      }
      expect(Buffer.concat(chunks).toString()).toBe('sftp stream content')
      expect(mockEndCalls).toBeGreaterThan(0)
    })
  })
})
