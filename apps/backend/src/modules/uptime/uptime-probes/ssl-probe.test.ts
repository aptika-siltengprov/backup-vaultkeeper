import { describe, it, expect, vi, beforeEach } from 'vitest'
import { EventEmitter } from 'node:events'
import tls from 'node:tls'

const { connectMock } = vi.hoisted(() => ({
  connectMock: vi.fn(),
}))

vi.mock(import('node:tls'), async (importOriginal) => {
  const orig = await importOriginal()
  return {
    ...orig,
    default: {
      ...orig.default,
      connect: connectMock,
    },
    connect: connectMock,
  }
})

import { executeSslProbe } from './ssl-probe.js'

interface MockTlsSocket extends EventEmitter {
  authorized?: boolean
  authorizationError?: string
  getPeerCertificate: () => unknown
  destroy: () => void
}

function createMockSocket(props: Partial<MockTlsSocket>): MockTlsSocket {
  const emitter = new EventEmitter() as MockTlsSocket
  emitter.authorized = props.authorized ?? true
  emitter.authorizationError = props.authorizationError
  emitter.getPeerCertificate = props.getPeerCertificate || vi.fn()
  emitter.destroy = props.destroy || vi.fn()
  return emitter
}

describe('ssl-probe', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('inspects valid SSL certificate, calculates days remaining and expiration', async () => {
    const futureDate = new Date(Math.floor((Date.now() + 30 * 24 * 60 * 60 * 1000) / 1000) * 1000) // 30 days ahead without ms
    let connectOptions: tls.ConnectionOptions | undefined

    connectMock.mockImplementation((...args: unknown[]) => {
      connectOptions = args[0] as tls.ConnectionOptions
      const cb = args.find((arg): arg is () => void => typeof arg === 'function')
      const socket = createMockSocket({
        authorized: true,
        getPeerCertificate: vi.fn().mockReturnValue({
          valid_to: futureDate.toUTCString(),
          subject: { CN: 'example.com' },
        }),
      })

      if (cb) {
        setTimeout(cb, 5)
      }
      return socket as unknown as tls.TLSSocket
    })

    const result = await executeSslProbe({
      target_host: 'example.com',
      target_port: 443,
      ssrfOptions: { enabled: false },
    })

    expect(connectOptions?.rejectUnauthorized).toBe(false)
    expect(result.state).toBe('UP')
    expect(result.ssl_days_remaining).toBeGreaterThanOrEqual(29)
    expect(result.ssl_expires_at).toBe(futureDate.toISOString())
    expect(result.tls_time_ms).toBeGreaterThanOrEqual(0)
    expect(result.error_message).toBeUndefined()
  })

  it('fails when peer certificate is expired, but still calculates expiration details', async () => {
    const pastDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) // 5 days ago

    connectMock.mockImplementation((...args: unknown[]) => {
      const cb = args.find((arg): arg is () => void => typeof arg === 'function')
      const socket = createMockSocket({
        authorized: false,
        authorizationError: 'CERT_HAS_EXPIRED',
        getPeerCertificate: vi.fn().mockReturnValue({
          valid_to: pastDate.toUTCString(),
          subject: { CN: 'expired.example.com' },
        }),
      })

      if (cb) {
        setTimeout(cb, 5)
      }
      return socket as unknown as tls.TLSSocket
    })

    const result = await executeSslProbe({
      target_host: 'expired.example.com',
      target_port: 443,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('expired')
    expect(result.ssl_days_remaining).toBeLessThan(0)
    expect(result.ssl_expires_at).toBeDefined()
  })

  it('fails when peer certificate verification fails with unauthorized error', async () => {
    const futureDate = new Date(Math.floor((Date.now() + 30 * 24 * 60 * 60 * 1000) / 1000) * 1000)

    connectMock.mockImplementation((...args: unknown[]) => {
      const cb = args.find((arg): arg is () => void => typeof arg === 'function')
      const socket = createMockSocket({
        authorized: false,
        authorizationError: 'SELF_SIGNED_CERT_IN_CHAIN',
        getPeerCertificate: vi.fn().mockReturnValue({
          valid_to: futureDate.toUTCString(),
        }),
      })

      if (cb) {
        setTimeout(cb, 5)
      }
      return socket as unknown as tls.TLSSocket
    })

    const result = await executeSslProbe({
      target_host: 'self-signed.example.com',
      target_port: 443,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('SELF_SIGNED_CERT_IN_CHAIN')
    expect(result.ssl_days_remaining).toBeGreaterThanOrEqual(29)
    expect(result.ssl_expires_at).toBe(futureDate.toISOString())
  })

  it('blocks SSL probe when host violates SSRF guard', async () => {
    const result = await executeSslProbe({
      target_host: '127.0.0.1',
      target_port: 443,
      ssrfOptions: { enabled: true },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('blocked network range')
  })
})
