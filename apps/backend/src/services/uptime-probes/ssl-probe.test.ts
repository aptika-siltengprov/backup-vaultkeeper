import { describe, it, expect, vi, beforeEach } from 'vitest'
import { EventEmitter } from 'node:events'
import tls from 'node:tls'

vi.mock(import('node:tls'), async (importOriginal) => {
  const orig = await importOriginal()
  return {
    ...orig,
    connect: vi.fn(),
  }
})

import { executeSslProbe } from './ssl-probe.js'

describe('ssl-probe', () => {
  const mockConnect = vi.mocked(tls.connect)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('inspects valid SSL certificate, calculates days remaining and expiration', async () => {
    const futureDate = new Date(Math.floor((Date.now() + 30 * 24 * 60 * 60 * 1000) / 1000) * 1000) // 30 days ahead without ms

    mockConnect.mockImplementation((...args: unknown[]) => {
      const cb = args.find((arg): arg is () => void => typeof arg === 'function')
      const socket = new EventEmitter() as any
      socket.authorized = true
      socket.getPeerCertificate = vi.fn().mockReturnValue({
        valid_to: futureDate.toUTCString(),
        subject: { CN: 'example.com' },
      })
      socket.destroy = vi.fn()

      if (cb) {
        setTimeout(cb, 5)
      }
      return socket
    })

    const result = await executeSslProbe({
      target_host: 'example.com',
      target_port: 443,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('UP')
    expect(result.ssl_days_remaining).toBeGreaterThanOrEqual(29)
    expect(result.ssl_expires_at).toBe(futureDate.toISOString())
    expect(result.tls_time_ms).toBeGreaterThanOrEqual(0)
    expect(result.error_message).toBeUndefined()
  })

  it('fails when peer certificate is expired', async () => {
    const pastDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) // 5 days ago

    mockConnect.mockImplementation((...args: unknown[]) => {
      const cb = args.find((arg): arg is () => void => typeof arg === 'function')
      const socket = new EventEmitter() as any
      socket.authorized = true
      socket.getPeerCertificate = vi.fn().mockReturnValue({
        valid_to: pastDate.toUTCString(),
        subject: { CN: 'expired.example.com' },
      })
      socket.destroy = vi.fn()

      if (cb) {
        setTimeout(cb, 5)
      }
      return socket
    })

    const result = await executeSslProbe({
      target_host: 'expired.example.com',
      target_port: 443,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('expired')
    expect(result.ssl_days_remaining).toBeLessThan(0)
  })

  it('fails when peer certificate verification fails (unauthorized)', async () => {
    const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)

    mockConnect.mockImplementation((...args: unknown[]) => {
      const cb = args.find((arg): arg is () => void => typeof arg === 'function')
      const socket = new EventEmitter() as any
      socket.authorized = false
      socket.authorizationError = 'SELF_SIGNED_CERT_IN_CHAIN'
      socket.getPeerCertificate = vi.fn().mockReturnValue({
        valid_to: futureDate.toUTCString(),
      })
      socket.destroy = vi.fn()

      if (cb) {
        setTimeout(cb, 5)
      }
      return socket
    })

    const result = await executeSslProbe({
      target_host: 'self-signed.example.com',
      target_port: 443,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('SELF_SIGNED_CERT_IN_CHAIN')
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
