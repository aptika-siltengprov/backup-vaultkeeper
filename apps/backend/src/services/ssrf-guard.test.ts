import { describe, it, expect, vi, beforeEach } from 'vitest'
import { lookup } from 'node:dns/promises'
import type { LookupAddress } from 'node:dns'

vi.mock(import('node:dns/promises'), () => ({
  lookup: vi.fn(),
}))

import { validateUrlNotSSRF, validateHostNotSSRF } from './ssrf-guard.js'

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
})

describe('validateUrlNotSSRF', () => {
  const mockLookup = vi.mocked(lookup as unknown as DnsLookupAll)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects URLs resolving to 127.0.0.1 (loopback)', async () => {
    mockLookup.mockResolvedValue([{ address: '127.0.0.1', family: 4 }])

    await expect(
      validateUrlNotSSRF('http://evil.com/api/backup/trigger', { enabled: true }),
    ).rejects.toThrow('blocked network range')
  })

  it('rejects URLs resolving to 10.x.x.x (private)', async () => {
    mockLookup.mockResolvedValue([{ address: '10.0.0.5', family: 4 }])

    await expect(
      validateUrlNotSSRF('http://internal.service/api', { enabled: true }),
    ).rejects.toThrow('blocked network range')
  })

  it('rejects URLs resolving to 172.16.x.x (private)', async () => {
    mockLookup.mockResolvedValue([{ address: '172.16.0.1', family: 4 }])

    await expect(validateUrlNotSSRF('http://corp.internal/api', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )
  })

  it('rejects URLs resolving to 192.168.x.x (private)', async () => {
    mockLookup.mockResolvedValue([{ address: '192.168.1.100', family: 4 }])

    await expect(validateUrlNotSSRF('http://router.local/api', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )
  })

  it('rejects URLs resolving to 169.254.169.254 (link-local / AWS metadata)', async () => {
    mockLookup.mockResolvedValue([{ address: '169.254.169.254', family: 4 }])

    await expect(
      validateUrlNotSSRF('http://metadata.service/api', { enabled: true }),
    ).rejects.toThrow('blocked network range')
  })

  it('rejects ::1 (IPv6 loopback) without DNS lookup', async () => {
    await expect(validateUrlNotSSRF('http://[::1]:8080/api', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )

    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('rejects fc00::/7 (IPv6 unique local) without DNS lookup', async () => {
    await expect(validateUrlNotSSRF('http://[fc00::1]/api', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )

    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('rejects fe80::/10 (IPv6 link-local) without DNS lookup', async () => {
    await expect(validateUrlNotSSRF('http://[fe80::1]/api', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )

    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('allows URLs resolving to public IPs', async () => {
    mockLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }])

    await expect(
      validateUrlNotSSRF('http://example.com/api', { enabled: true }),
    ).resolves.toBeUndefined()
  })

  it('rejects direct IP 127.0.0.1 without DNS lookup', async () => {
    await expect(
      validateUrlNotSSRF('http://127.0.0.1:3000/api', { enabled: true }),
    ).rejects.toThrow('blocked network range')

    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('rejects direct IP 0.0.0.0 without DNS lookup', async () => {
    await expect(validateUrlNotSSRF('http://0.0.0.0:3000/api', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )

    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('allows all URLs when SSRF check is disabled', async () => {
    await expect(
      validateUrlNotSSRF('http://127.0.0.1/api', { enabled: false }),
    ).resolves.toBeUndefined()

    await expect(
      validateUrlNotSSRF('http://192.168.1.1/api', { enabled: false }),
    ).resolves.toBeUndefined()

    await expect(
      validateUrlNotSSRF('http://169.254.169.254/api', { enabled: false }),
    ).resolves.toBeUndefined()

    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('strips IPv4-mapped IPv6 prefix before checking', async () => {
    mockLookup.mockResolvedValue([{ address: '::ffff:127.0.0.1', family: 6 }])

    await expect(validateUrlNotSSRF('http://evil.com/api', { enabled: true })).rejects.toThrow(
      'blocked network range',
    )
  })

  it('rejects when any DNS record in multi-record response resolves to a private range', async () => {
    // First record is public, second is loopback — should still block
    mockLookup.mockResolvedValue([
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ])

    await expect(
      validateUrlNotSSRF('http://mixed-dns.example.com/api', { enabled: true }),
    ).rejects.toThrow('blocked network range')
  })
})
