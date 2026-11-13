import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  resolve4,
  resolve6,
  resolveCname,
  resolveMx,
  resolveTxt,
  resolveNs,
} from 'node:dns/promises'

vi.mock(import('node:dns/promises'), () => ({
  resolve4: vi.fn(),
  resolve6: vi.fn(),
  resolveCname: vi.fn(),
  resolveMx: vi.fn(),
  resolveTxt: vi.fn(),
  resolveNs: vi.fn(),
  lookup: vi.fn(),
}))

import { executeDnsProbe } from './dns-probe.js'

describe('dns-probe', () => {
  const mockResolve4 = vi.mocked(resolve4)
  const mockResolve6 = vi.mocked(resolve6)
  const mockResolveCname = vi.mocked(resolveCname)
  const mockResolveMx = vi.mocked(resolveMx)
  const mockResolveTxt = vi.mocked(resolveTxt)
  const mockResolveNs = vi.mocked(resolveNs)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('resolves A records and verifies expected value', async () => {
    mockResolve4.mockResolvedValue(['93.184.216.34', '93.184.216.35'])

    const result = await executeDnsProbe({
      target_host: 'example.com',
      dns_record_type: 'A',
      dns_expected_value: '93.184.216.34',
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('UP')
    expect(result.resolved_values).toContain('93.184.216.34')
    expect(result.dns_time_ms).toBeGreaterThanOrEqual(0)
    expect(result.error_message).toBeUndefined()
  })

  it('fails when resolved A record does not match expected value', async () => {
    mockResolve4.mockResolvedValue(['93.184.216.34'])

    const result = await executeDnsProbe({
      target_host: 'example.com',
      dns_record_type: 'A',
      dns_expected_value: '1.2.3.4',
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('expected value')
  })

  it('rejects partial substring IP matches for A records (e.g. 11.2.3.45 should not match 1.2.3.4)', async () => {
    mockResolve4.mockResolvedValue(['11.2.3.45', '21.2.3.4'])

    const result = await executeDnsProbe({
      target_host: 'example.com',
      dns_record_type: 'A',
      dns_expected_value: '1.2.3.4',
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('expected value')
  })

  it('resolves MX and TXT records', async () => {
    mockResolveMx.mockResolvedValue([{ exchange: 'mail.example.com', priority: 10 }])
    mockResolveTxt.mockResolvedValue([['v=spf1 include:_spf.google.com ~all']])

    const mxResult = await executeDnsProbe({
      target_host: 'example.com',
      dns_record_type: 'MX',
      dns_expected_value: 'mail.example.com',
      ssrfOptions: { enabled: false },
    })
    expect(mxResult.state).toBe('UP')
    expect(mxResult.resolved_values).toContain('mail.example.com (priority: 10)')

    const txtResult = await executeDnsProbe({
      target_host: 'example.com',
      dns_record_type: 'TXT',
      dns_expected_value: 'v=spf1',
      ssrfOptions: { enabled: false },
    })
    expect(txtResult.state).toBe('UP')
    expect(txtResult.resolved_values?.[0]).toContain('v=spf1')
  })

  it('resolves AAAA, CNAME, and NS records', async () => {
    mockResolve6.mockResolvedValue(['2606:2800:220:1:248:1893:25c8:1946'])
    mockResolveCname.mockResolvedValue(['target.cdn.example.com'])
    mockResolveNs.mockResolvedValue(['ns1.example.com', 'ns2.example.com'])

    const aaaaResult = await executeDnsProbe({
      target_host: 'example.com',
      dns_record_type: 'AAAA',
      dns_expected_value: '2606:2800:220:1:248:1893:25c8:1946',
      ssrfOptions: { enabled: false },
    })
    expect(aaaaResult.state).toBe('UP')
    expect(aaaaResult.resolved_values?.[0]).toBe('2606:2800:220:1:248:1893:25c8:1946')

    const cnameResult = await executeDnsProbe({
      target_host: 'cdn.example.com',
      dns_record_type: 'CNAME',
      dns_expected_value: 'target.cdn.example.com',
      ssrfOptions: { enabled: false },
    })
    expect(cnameResult.state).toBe('UP')

    const nsResult = await executeDnsProbe({
      target_host: 'example.com',
      dns_record_type: 'NS',
      dns_expected_value: 'ns1.example.com',
      ssrfOptions: { enabled: false },
    })
    expect(nsResult.state).toBe('UP')
  })

  it('fails when DNS resolution rejects with ENOTFOUND', async () => {
    mockResolve4.mockRejectedValue(new Error('queryA ENOTFOUND nonexistent.domain'))

    const result = await executeDnsProbe({
      target_host: 'nonexistent.domain',
      dns_record_type: 'A',
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('ENOTFOUND')
  })

  it('blocks target when SSRF guard rejects host', async () => {
    const result = await executeDnsProbe({
      target_host: '127.0.0.1',
      dns_record_type: 'A',
      ssrfOptions: { enabled: true },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('blocked network range')
  })
})
