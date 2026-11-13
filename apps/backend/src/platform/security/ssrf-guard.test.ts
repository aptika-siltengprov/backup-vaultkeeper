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
  })
})
