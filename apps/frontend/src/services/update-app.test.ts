import { expect, it, vi, beforeEach } from 'vitest'
import { updateApp } from './update-app'
import type { AppInput } from '@/types'

const validInput: AppInput = {
  name: 'Updated App',
  url: 'https://updated.com',
  description: 'Updated description',
  status: 'active',
  tags: ['tag1'],
}

const mockAppResponse = {
  id: 1,
  name: 'Updated App',
  url: 'https://updated.com',
  description: 'Updated description',
  status: 'active',
  logo_path: 'uploads/logos/new-logo.png',
  tags: ['tag1'],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
  backup_schedule: null,
  verification_schedule: null,
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends PUT to /api/apps/:id with FormData', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await updateApp({ appId: 1, values: validInput, file: null, clearLogo: false })

  expect(fetchSpy).toHaveBeenCalledTimes(1)
  const [url, init] = fetchSpy.mock.calls[0]
  expect(url).toBe('/api/apps/1')
  expect(init?.method).toBe('PUT')
  expect(init?.body).toBeInstanceOf(FormData)
})

it('includes logo file in FormData when provided', async () => {
  const file = new File(['logo-content'], 'logo.png', { type: 'image/png' })
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await updateApp({ appId: 1, values: validInput, file, clearLogo: false })

  const init = fetchSpy.mock.calls[0][1]
  const body = init?.body as FormData
  expect(body.get('logo')).toBe(file)
})

it('includes clearLogo=true when clearLogo is true', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await updateApp({ appId: 1, values: validInput, file: null, clearLogo: true })

  const init = fetchSpy.mock.calls[0][1]
  const body = init?.body as FormData
  expect(body.get('clearLogo')).toBe('true')
})

it('omits clearLogo when false', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await updateApp({ appId: 1, values: validInput, file: null, clearLogo: false })

  const init = fetchSpy.mock.calls[0][1]
  const body = init?.body as FormData
  expect(body.get('clearLogo')).toBeNull()
})

it('includes verification_schedule in FormData when provided', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await updateApp({
    appId: 1,
    values: { ...validInput, verificationSchedule: '0 2 * * *' },
    file: null,
    clearLogo: false,
  })

  const init = fetchSpy.mock.calls[0][1]
  const body = init?.body as FormData
  expect(body.get('verification_schedule')).toBe('0 2 * * *')
})

it('includes backup_schedule in FormData when provided', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await updateApp({
    appId: 1,
    values: { ...validInput, backupSchedule: '0 2 * * *' },
    file: null,
    clearLogo: false,
  })

  const init = fetchSpy.mock.calls[0][1]
  const body = init?.body as FormData
  expect(body.get('backup_schedule')).toBe('0 2 * * *')
})

it('includes defaultStorageTargetId in FormData when provided', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await updateApp({
    appId: 1,
    values: { ...validInput, defaultStorageTargetId: 42 },
    file: null,
    clearLogo: false,
  })

  const init = fetchSpy.mock.calls[0][1]
  const body = init?.body as FormData
  expect(body.get('default_storage_target_id')).toBe('42')
})

it('returns typed App data on success', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  const result = await updateApp({ appId: 1, values: validInput, file: null, clearLogo: false })

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.id).toBe(1)
    expect(result.data.name).toBe('Updated App')
    expect(result.data.logoPath).toBe('uploads/logos/new-logo.png')
    expect(result.data.tags).toEqual(['tag1'])
  }
})

it('returns error on 404', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 404,
    json: () => Promise.resolve({ message: 'App not found' }),
  } as Response)

  const result = await updateApp({ appId: 999, values: validInput, file: null, clearLogo: false })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('App not found')
  }
})

it('returns fieldErrors from server', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () =>
      Promise.resolve({
        message: 'Validation failed',
        fieldErrors: { url: ['Must be a valid URL'] },
      }),
  } as Response)

  const result = await updateApp({ appId: 1, values: validInput, file: null, clearLogo: false })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.fieldErrors).toEqual({ url: ['Must be a valid URL'] })
  }
})

it('handles AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const result = await updateApp({ appId: 1, values: validInput, file: null, clearLogo: false })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})

it('handles network failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

  const result = await updateApp({ appId: 1, values: validInput, file: null, clearLogo: false })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Network error')
  }
})
