import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../../platform/index.js', () => ({
  validateUrlNotSSRF: vi.fn().mockResolvedValue(undefined),
}))

const { sendTrigger } = await import('./trigger-sender.js')

describe('sendTrigger', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('sends { job_id, storage_target_id } without callback_url in POST body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await sendTrigger('https://client.example.com', 'trig_secret', 'bk_123', 7)

    expect(result).toEqual({ success: true, status: 202 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://client.example.com/api/backup/trigger')
    expect(init.method).toBe('POST')
    const body = JSON.parse(init.body as string)
    expect(body).toEqual({
      job_id: 'bk_123',
      storage_target_id: 7,
    })
    expect(body).not.toHaveProperty('callback_url')
  })

  it('strips trailing slashes from appUrl before appending /api/backup/trigger', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await sendTrigger('https://client.example.com///', 'trig_secret', 'bk_123', 7)

    expect(result).toEqual({ success: true, status: 202 })
    expect(fetchMock.mock.calls[0][0]).toBe('https://client.example.com/api/backup/trigger')
  })
})
