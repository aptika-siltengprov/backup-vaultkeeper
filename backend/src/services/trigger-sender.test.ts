import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { lookup } from 'node:dns/promises'
import type { LookupAddress } from 'node:dns'

vi.mock(import('node:dns/promises'), () => ({
  lookup: vi.fn(),
}))

import { sendTrigger } from './trigger-sender.js'

describe('sendTrigger', () => {
  const appUrl = 'http://my-app:8080'
  const triggerToken = 'tr_abc123'
  const jobId = 'bk_001'
  const callbackUrl = 'http://monitor:3000/api/backup-jobs/bk_001/result'
  const storageTargetId = 1
  type DnsLookupAll = (hostname: string, options: { all: true }) => Promise<LookupAddress[]>
  const mockLookup = vi.mocked(lookup as unknown as DnsLookupAll)

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
      }),
    )
    mockLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }])
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends POST to appUrl/api/backup/trigger with Authorization header and JSON body', async () => {
    const result = await sendTrigger(appUrl, triggerToken, jobId, callbackUrl, storageTargetId)

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(
      'http://my-app:8080/api/backup/trigger',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer tr_abc123',
        },
        body: JSON.stringify({
          job_id: 'bk_001',
          callback_url: callbackUrl,
          storage_target_id: storageTargetId,
        }),
      }),
    )
    expect(result).toEqual({ success: true, status: 200 })
  })

  it('returns success: false with status when app returns non-200', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: vi.fn().mockResolvedValue('Internal Server Error'),
      }),
    )

    const result = await sendTrigger(appUrl, triggerToken, jobId, callbackUrl, storageTargetId)

    expect(result).toEqual({
      success: false,
      status: 500,
      error: 'App returned 500: Internal Server Error',
    })
  })

  it('returns success: false when app returns non-200 without error text', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        text: vi.fn().mockResolvedValue(''),
      }),
    )

    const result = await sendTrigger(appUrl, triggerToken, jobId, callbackUrl, storageTargetId)

    expect(result).toEqual({
      success: false,
      status: 502,
      error: 'App returned 502',
    })
  })

  it('returns success: false with error on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('getaddrinfo ENOTFOUND my-app')))

    const result = await sendTrigger(appUrl, triggerToken, jobId, callbackUrl, storageTargetId)

    expect(result).toEqual({
      success: false,
      status: undefined,
      error: 'App unreachable: getaddrinfo ENOTFOUND my-app',
    })
  })

  it('returns success: false on DNS failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))

    const result = await sendTrigger(appUrl, triggerToken, jobId, callbackUrl, storageTargetId)

    expect(result).toEqual({
      success: false,
      status: undefined,
      error: 'App unreachable: fetch failed',
    })
  })

  it('uses a timeout signal with AbortSignal.timeout', async () => {
    await sendTrigger(appUrl, triggerToken, jobId, callbackUrl, storageTargetId)

    const callArgs = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    const options = callArgs[1]
    expect(options.signal).toBeInstanceOf(AbortSignal)
  })

  describe('SSRF guard integration', () => {
    const ssrfAppUrl = 'http://evil.com:8080'

    it('returns success: false when URL resolves to blocked IP and does not call fetch', async () => {
      mockLookup.mockResolvedValue([{ address: '127.0.0.1', family: 4 }])

      const result = await sendTrigger(
        ssrfAppUrl,
        triggerToken,
        jobId,
        callbackUrl,
        storageTargetId,
        {
          ssrfEnabled: true,
        },
      )

      expect(result).toEqual({
        success: false,
        status: undefined,
        error: 'App URL resolves to a blocked network range (loopback)',
      })
      expect(fetch).not.toHaveBeenCalled()
    })

    it('allows URLs resolving to public IPs when SSRF guard is enabled', async () => {
      mockLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }])

      const result = await sendTrigger(
        ssrfAppUrl,
        triggerToken,
        jobId,
        callbackUrl,
        storageTargetId,
        {
          ssrfEnabled: true,
        },
      )

      expect(result.success).toBe(true)
      expect(fetch).toHaveBeenCalledTimes(1)
    })
  })
})
