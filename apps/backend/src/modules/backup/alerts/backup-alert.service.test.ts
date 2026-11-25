import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { sendBackupAlert, type BackupAlertPayload } from './backup-alert.service.js'

const mockLogger = vi.hoisted(() => ({
  warn: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
}))

vi.mock('../../../utils/logger.js', () => ({
  logger: mockLogger,
}))

const samplePayload: BackupAlertPayload = {
  event: 'backup_job_failed',
  severity: 'error',
  timestamp: '2026-11-25T05:30:00.000Z',
  message: 'Backup job #42 failed for project Alpha (alpha): client_reported',
  project: { id: 1, name: 'Alpha', key: 'alpha' },
  job: {
    id: 42,
    status: 'failed',
    failureReason: 'client_reported',
    triggerSource: 'manual',
    errorMessage: 'disk full',
  },
}

describe('sendBackupAlert', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('is a silent no-op when webhookUrl is unset or empty', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock as unknown as typeof fetch

    await sendBackupAlert(samplePayload, { webhookUrl: undefined })
    await sendBackupAlert(samplePayload, { webhookUrl: '' })

    expect(fetchMock).not.toHaveBeenCalled()
    expect(mockLogger.warn).not.toHaveBeenCalled()
  })

  it('sends POST with Content-Type application/json, Bearer token when configured, and 10s timeout signal', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    globalThis.fetch = fetchMock as unknown as typeof fetch

    await sendBackupAlert(samplePayload, {
      webhookUrl: 'http://127.0.0.1:9000/webhook',
      webhookToken: 'my-secret-token',
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://127.0.0.1:9000/webhook')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer my-secret-token',
    })
    expect(JSON.parse(init.body)).toEqual(samplePayload)
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('omits Authorization header when webhookToken is not configured', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock as unknown as typeof fetch

    await sendBackupAlert(samplePayload, {
      webhookUrl: 'https://hooks.example.com/backup',
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, init] = fetchMock.mock.calls[0]
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
    })
  })

  it('retries once on HTTP 5xx and succeeds if second attempt returns 2xx', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('bad gateway', { status: 502 }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))
    globalThis.fetch = fetchMock as unknown as typeof fetch

    await sendBackupAlert(samplePayload, {
      webhookUrl: 'https://hooks.example.com/backup',
      retryDelayMs: 0,
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(mockLogger.warn).not.toHaveBeenCalled()
  })

  it('retries once on network error, logs warning on final failure, and never throws', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'))
    globalThis.fetch = fetchMock as unknown as typeof fetch

    await expect(
      sendBackupAlert(samplePayload, {
        webhookUrl: 'https://hooks.example.com/backup',
        retryDelayMs: 0,
      }),
    ).resolves.toBeUndefined()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(mockLogger.warn).toHaveBeenCalledTimes(1)
  })

  it('does not retry on HTTP 4xx and logs warning', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('bad request', { status: 400 }))
    globalThis.fetch = fetchMock as unknown as typeof fetch

    await expect(
      sendBackupAlert(samplePayload, {
        webhookUrl: 'https://hooks.example.com/backup',
        retryDelayMs: 0,
      }),
    ).resolves.toBeUndefined()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(mockLogger.warn).toHaveBeenCalledTimes(1)
  })
})
