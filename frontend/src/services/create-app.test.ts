import { expect, it, vi, beforeEach } from 'vitest'
import { createApp } from './create-app'
import type { AppInput } from '@/types'

const validInput: AppInput = {
  name: 'Test App',
  url: 'https://test.com',
  description: 'A test app',
  status: 'active',
  tags: ['tag1', 'tag2'],
}

const mockAppResponse = {
  id: 1,
  name: 'Test App',
  url: 'https://test.com',
  description: 'A test app',
  status: 'active',
  logo_path: null,
  tags: ['tag1', 'tag2'],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  backup_schedule: null,
  verification_schedule: null,
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends POST to /api/apps with FormData', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await createApp({ values: validInput, file: null })

  expect(fetchSpy).toHaveBeenCalledTimes(1)
  const [url, init] = fetchSpy.mock.calls[0]
  expect(url).toBe('/api/apps')
  expect(init?.method).toBe('POST')
  expect(init?.body).toBeInstanceOf(FormData)
})

it('includes logo file in FormData when provided', async () => {
  const file = new File(['logo-content'], 'logo.png', { type: 'image/png' })
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await createApp({ values: validInput, file })

  const init = fetchSpy.mock.calls[0][1]
  const body = init?.body as FormData
  expect(body.get('logo')).toBe(file)
})

it('omits logo field when no file', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await createApp({ values: validInput, file: null })

  const init = fetchSpy.mock.calls[0][1]
  const body = init?.body as FormData
  expect(body.get('logo')).toBeNull()
})

it('includes name, url, description, status, tags in FormData', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await createApp({ values: validInput, file: null })

  const init = fetchSpy.mock.calls[0][1]
  const body = init?.body as FormData
  expect(body.get('name')).toBe('Test App')
  expect(body.get('url')).toBe('https://test.com')
  expect(body.get('description')).toBe('A test app')
  expect(body.get('status')).toBe('active')
  expect(body.get('tags')).toBe(JSON.stringify(['tag1', 'tag2']))
})

it('includes verification_schedule in FormData when provided', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  await createApp({
    values: { ...validInput, verificationSchedule: '0 2 * * *' },
    file: null,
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

  await createApp({
    values: { ...validInput, backupSchedule: '0 2 * * *' },
    file: null,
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

  await createApp({
    values: { ...validInput, defaultStorageTargetId: 42 },
    file: null,
  })

  const init = fetchSpy.mock.calls[0][1]
  const body = init?.body as FormData
  expect(body.get('default_storage_target_id')).toBe('42')
})

it('returns success with mapped App data on 200', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppResponse),
  } as Response)

  const result = await createApp({ values: validInput, file: null })

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.id).toBe(1)
    expect(result.data.name).toBe('Test App')
    expect(result.data.logoPath).toBeNull()
    expect(result.data.createdAt).toBe('2026-01-01T00:00:00Z')
  }
})

it('returns { success: false, error } on 400', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve({ message: 'Name is already taken' }),
  } as Response)

  const result = await createApp({ values: validInput, file: null })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Name is already taken')
  }
})

it('returns fieldErrors when server sends them', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () =>
      Promise.resolve({
        message: 'Validation failed',
        fieldErrors: { name: ['already exists'] },
      }),
  } as Response)

  const result = await createApp({ values: validInput, file: null })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.fieldErrors).toEqual({ name: ['already exists'] })
  }
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const result = await createApp({ values: validInput, file: null })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})

it('returns generic error on network failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

  const result = await createApp({ values: validInput, file: null })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Network error')
  }
})
