import { describe, it, expect, vi, beforeEach } from 'vitest'
import { lookup } from 'node:dns/promises'
import type { LookupAddress } from 'node:dns'

vi.mock(import('node:dns/promises'), () => ({
  lookup: vi.fn(),
}))

import { validateUrlNotSSRF, validateHostNotSSRF, isIPBlocked } from './ssrf-guard.js'

type DnsLookupAll = (hostname: string, options: { all: true }) => Promise<LookupAddress[]>

describe('validateHostNotSSRF', () => {
  const mockLookup = vi.mocked(lookup as unknown as DnsLookupAll)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects raw IP 127.0.0.1', async () => {
    await expect(validateHostNotSSRF('127.0.0.1', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )
    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('rejects raw IPv6 ::1', async () => {
    await expect(validateHostNotSSRF('::1', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )
    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('rejects bracketed IPv6 [::1]', async () => {
    await expect(validateHostNotSSRF('[::1]', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )
    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('rejects cloud metadata hostname metadata.google.internal', async () => {
    await expect(
      validateHostNotSSRF('metadata.google.internal', { enabled: true }),
    ).rejects.toThrow('blocked network range')
  })

  it('rejects hostname resolving to RFC1918 private IP', async () => {
    mockLookup.mockResolvedValue([{ address: '10.0.1.5', family: 4 }])
    await expect(validateHostNotSSRF('internal.corp', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )
    expect(mockLookup).toHaveBeenCalledWith('internal.corp', { all: true })
  })

  it('allows public hostname', async () => {
    mockLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }])
    await expect(validateHostNotSSRF('example.com', { enabled: true })).resolves.toBeUndefined()
  })

  it('allows public IP', async () => {
    await expect(validateHostNotSSRF('93.184.216.34', { enabled: true })).resolves.toBeUndefined()
    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('skips validation when enabled is false', async () => {
    await expect(validateHostNotSSRF('127.0.0.1', { enabled: false })).resolves.toBeUndefined()
  })
})

describe('validateUrlNotSSRF', () => {
  it('validates URL hostname against SSRF', async () => {
    await expect(
      validateUrlNotSSRF('http://127.0.0.1:8080/path', { enabled: true }),
    ).rejects.toThrow('blocked network range')
  })
})

describe('isIPBlocked', () => {
  it('returns true for loopback and private IPs', () => {
    expect(isIPBlocked('127.0.0.1')).toBe(true)
    expect(isIPBlocked('10.0.0.1')).toBe(true)
    expect(isIPBlocked('192.168.1.1')).toBe(true)
    expect(isIPBlocked('::1')).toBe(true)
  })

  it('returns false for public IPs', () => {
    expect(isIPBlocked('93.184.216.34')).toBe(false)
    expect(isIPBlocked('8.8.8.8')).toBe(false)
    expect(isIPBlocked('2606:2800:220:1:248:1893:25c8:1946')).toBe(false)
  })

  it('blocks dotted-quad and hex-serialized IPv4-mapped IPv6 addresses', () => {
    expect(isIPBlocked('::ffff:127.0.0.1')).toBe(true)
    expect(isIPBlocked('::ffff:7f00:1')).toBe(true)
    expect(isIPBlocked('::ffff:7f00:0001')).toBe(true)
    expect(isIPBlocked('0:0:0:0:0:ffff:7f00:1')).toBe(true)
    expect(isIPBlocked('::FFFF:A9FE:A9FE')).toBe(true)
    expect(isIPBlocked('::ffff:169.254.169.254')).toBe(true)
    expect(isIPBlocked('::ffff:0a00:0001')).toBe(true)
    expect(isIPBlocked('::ffff:c0a8:0101')).toBe(true)
    expect(isIPBlocked('::ffff:ac10:0001')).toBe(true)
    expect(isIPBlocked('::ffff:6440:0001')).toBe(true)
    expect(isIPBlocked('::ffff:0000:0001')).toBe(true)
    // Public IPv4-mapped IPv6 stays allowed
    expect(isIPBlocked('::ffff:93.184.216.34')).toBe(false)
    expect(isIPBlocked('::ffff:5db8:d822')).toBe(false)
  })

  it('blocks IPv4-compatible, NAT64, 6to4, Teredo, and multicast IPv6 ranges', () => {
    expect(isIPBlocked('::')).toBe(true)
    expect(isIPBlocked('::127.0.0.1')).toBe(true)
    expect(isIPBlocked('::7f00:1')).toBe(true)
    expect(isIPBlocked('64:ff9b::127.0.0.1')).toBe(true)
    expect(isIPBlocked('64:ff9b::7f00:1')).toBe(true)
    expect(isIPBlocked('64:ff9b:1::1')).toBe(true)
    expect(isIPBlocked('2002:7f00:0001::')).toBe(true)
    expect(isIPBlocked('2001:0000:4136:e378:8000:63bf:3fff:fdd2')).toBe(true)
    expect(isIPBlocked('ff02::1')).toBe(true)
    expect(isIPBlocked('ff0e::1')).toBe(true)
  })
})

describe('validateUrlNotSSRF IPv6 bypass hardening', () => {
  it('blocks hex-serialized IPv4-mapped loopback and metadata URLs', async () => {
    await expect(validateUrlNotSSRF('http://[::ffff:7f00:1]/', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )
    await expect(
      validateUrlNotSSRF('http://[::ffff:a9fe:a9fe]/latest/meta-data/', { enabled: true }),
    ).rejects.toThrow('blocked network range')
    await expect(
      validateUrlNotSSRF('http://[64:ff9b::7f00:1]/', { enabled: true }),
    ).rejects.toThrow('blocked network range')
    await expect(validateUrlNotSSRF('http://[2002:7f00:1::]/', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )
  })
})
