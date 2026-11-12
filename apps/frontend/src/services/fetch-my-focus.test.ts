import { beforeEach, expect, it, vi } from 'vitest'
import { fetchMyFocus } from './fetch-my-focus'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('fetchMyFocus requests GET /api/my-focus with today query param and AbortSignal', async () => {
  const payload = {
    today: '2026-11-12',
    overdue: [],
    inProgress: [],
    dueNext7Days: [],
  }
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(payload),
  } as Response)

  const controller = new AbortController()
  expect(await fetchMyFocus('2026-11-12', controller.signal)).toEqual(payload)
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/my-focus?today=2026-11-12')
  expect(vi.mocked(fetch).mock.calls[0][1]?.signal).toBe(controller.signal)
})

it('fetchMyFocus defaults today to local calendar date YYYY-MM-DD', async () => {
  const payload = {
    today: '2026-11-12',
    overdue: [],
    inProgress: [],
    dueNext7Days: [],
  }
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(payload),
  } as Response)

  await fetchMyFocus()
  expect(vi.mocked(fetch).mock.calls[0][0]).toMatch(/^\/api\/my-focus\?today=\d{4}-\d{2}-\d{2}$/)
})

it('fetchMyFocus throws on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 500 } as Response)

  await expect(fetchMyFocus('2026-11-12')).rejects.toThrow('Failed to fetch My Focus')
})
