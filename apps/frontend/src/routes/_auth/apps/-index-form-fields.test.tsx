import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderAppsRoute, mockAppsRaw } from './-apps-test-utils'

describe('Apps Route - Logo, Target, and Schedules', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  describe('logo upload', () => {
    it('shows validation error for non-image file type', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      expect(screen.getByText('Add App')).toBeInTheDocument()

      const fileInput = screen.getByLabelText(/logo/i)
      const textFile = new File(['text content'], 'file.txt', { type: 'text/plain' })
      fireEvent.change(fileInput, { target: { files: [textFile] } })

      expect(
        await screen.findByText('Only PNG, JPG, WebP, and SVG images are allowed'),
      ).toBeInTheDocument()
    })

    it('shows validation error for oversized file', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const fileInput = screen.getByLabelText(/logo/i)
      const largeFile = new File(['x'.repeat(600 * 1024)], 'large.png', { type: 'image/png' })
      fireEvent.change(fileInput, { target: { files: [largeFile] } })

      expect(await screen.findByText('File size must be under 500 KB')).toBeInTheDocument()
    })

    it('submits form as multipart/form-data when logo file is selected', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const dialog = screen.getByRole('dialog')
      const nameInput = within(dialog).getByLabelText(/name/i)
      const urlInput = within(dialog).getByLabelText(/url/i)
      fireEvent.change(nameInput, { target: { value: 'Logo App' } })
      fireEvent.change(urlInput, { target: { value: 'https://logoapp.com' } })

      const fileInput = screen.getByLabelText(/logo/i)
      const logoFile = new File(['fake-image'], 'logo.png', { type: 'image/png' })
      fireEvent.change(fileInput, { target: { files: [logoFile] } })

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
        const method = init?.method || 'GET'
        if (typeof input === 'string') {
          if (input === '/api/apps' && method === 'POST') {
            return Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve({
                  id: 3,
                  name: 'Logo App',
                  url: 'https://logoapp.com',
                  description: null,
                  status: 'active',
                  logo_path: 'uploads/logos/logo.png',
                  tags: [],
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                  backup_schedule: null,
                }),
            } as Response)
          }
          if (input === '/api/apps' && method === 'GET') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve(mockAppsRaw),
            } as Response)
          }
          if (input === '/api/storage-targets') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve([]),
            } as Response)
          }
        }
        return Promise.reject(new Error(`Unexpected fetch: ${input}`))
      })

      const saveBtn = screen.getByRole('button', { name: /save app/i })
      fireEvent.click(saveBtn)

      await waitFor(() => {
        expect(screen.queryByText('Add App')).not.toBeInTheDocument()
      })

      const [, options] = fetchSpy.mock.calls.find(
        ([url, init]) => url === '/api/apps' && init?.method === 'POST',
      )!

      expect(options?.method).toBe('POST')
      expect(options?.body).toBeInstanceOf(FormData)
      expect(options?.headers).toBeUndefined()
    })

    it('displays existing logo preview in edit mode', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const editBtn = screen.getAllByRole('button', { name: 'Edit' })[1]
      fireEvent.click(editBtn)

      expect(screen.getByText('Edit App')).toBeInTheDocument()

      const previewImg = screen.getByAltText('Logo preview') as HTMLImageElement
      expect(previewImg.src).toContain('/uploads/logos/apptwo.png')
    })

    it('shows live identicon preview based on name field value', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const nameInput = within(screen.getByRole('dialog')).getByLabelText(/name/i)
      fireEvent.change(nameInput, { target: { value: 'MyCustomApp' } })

      const previewImg = screen.getByAltText('Logo preview') as HTMLImageElement
      expect(previewImg.src).toContain('api.dicebear.com')
      expect(previewImg.src).toContain('seed=MyCustomApp')
    })
  })

  describe('Default Storage Target Selection', () => {
    it('shows active storage targets in dropdown and submits choice', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      expect(screen.getByText('Add App')).toBeInTheDocument()

      const dialog = screen.getByRole('dialog')
      const nameInput = within(dialog).getByLabelText(/name/i)
      const urlInput = within(dialog).getByLabelText(/url/i)
      fireEvent.change(nameInput, { target: { value: 'Targeted App' } })
      fireEvent.change(urlInput, { target: { value: 'https://targeted.com' } })

      const targetTrigger = screen.getByRole('combobox', { name: /Default Storage Target/i })
      fireEvent.click(targetTrigger)

      const targetOption = await screen.findByRole('option', { name: 'Target A' })
      expect(targetOption).toBeInTheDocument()

      expect(screen.queryByRole('option', { name: 'Target B' })).not.toBeInTheDocument()

      fireEvent.click(targetOption)

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
        const method = init?.method || 'GET'
        if (typeof input === 'string') {
          if (input === '/api/apps' && method === 'POST') {
            return Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve({
                  id: 4,
                  name: 'Targeted App',
                  url: 'https://targeted.com',
                  description: null,
                  status: 'active',
                  logo_path: null,
                  tags: [],
                  default_storage_target_id: 101,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                  backup_schedule: null,
                }),
            } as Response)
          }
          if (input === '/api/apps' && method === 'GET') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve(mockAppsRaw),
            } as Response)
          }
          if (input === '/api/storage-targets') {
            return Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve([
                  {
                    id: 101,
                    name: 'Target A',
                    type: 'local',
                    status: 'active',
                    created_at: 'now',
                    updated_at: 'now',
                    local_path: '/tmp/a',
                  },
                ]),
            } as Response)
          }
        }
        return Promise.reject(new Error(`Unexpected fetch: ${input}`))
      })

      const saveBtn = screen.getByRole('button', { name: /save app/i })
      fireEvent.click(saveBtn)

      await waitFor(() => {
        expect(screen.queryByText('Add App')).not.toBeInTheDocument()
      })

      const [, options] = fetchSpy.mock.calls.find(
        ([url, init]) => url === '/api/apps' && init?.method === 'POST',
      )!

      expect(options?.method).toBe('POST')
      const formData = options?.body as FormData
      expect(formData.get('name')).toBe('Targeted App')
      expect(formData.get('url')).toBe('https://targeted.com')
      expect(formData.get('default_storage_target_id')).toBe('101')
    })
  })

  describe('Cron Schedule Fields', () => {
    it('shows both cron schedule fields in create modal', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      expect(screen.getByText('Add App')).toBeInTheDocument()
      expect(screen.getByLabelText(/backup schedule/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/verification schedule/i)).toBeInTheDocument()
    })

    it('submits backupSchedule value in FormData', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const dialog = screen.getByRole('dialog')
      const nameInput = within(dialog).getByLabelText(/name/i)
      const urlInput = within(dialog).getByLabelText(/url/i)
      fireEvent.change(nameInput, { target: { value: 'Scheduled App' } })
      fireEvent.change(urlInput, { target: { value: 'https://scheduled.com' } })

      const hourlyBtns = screen.getAllByText('Hourly')
      fireEvent.click(hourlyBtns[0])

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
        const method = init?.method || 'GET'
        if (typeof input === 'string') {
          if (input === '/api/apps' && method === 'POST') {
            return Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve({
                  id: 5,
                  name: 'Scheduled App',
                  url: 'https://scheduled.com',
                  description: null,
                  status: 'active',
                  logo_path: null,
                  tags: [],
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                  backup_schedule: '0 * * * *',
                }),
            } as Response)
          }
          if (input === '/api/apps' && method === 'GET') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve(mockAppsRaw),
            } as Response)
          }
          if (input === '/api/storage-targets') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve([]),
            } as Response)
          }
        }
        return Promise.reject(new Error(`Unexpected fetch: ${input}`))
      })

      const saveBtn = screen.getByRole('button', { name: /save app/i })
      fireEvent.click(saveBtn)

      await waitFor(() => {
        expect(screen.queryByText('Add App')).not.toBeInTheDocument()
      })

      const [, options] = fetchSpy.mock.calls.find(
        ([url, init]) => url === '/api/apps' && init?.method === 'POST',
      )!

      const formData = options?.body as FormData
      expect(formData.get('backup_schedule')).toBe('0 * * * *')
    })

    it('submits verificationSchedule value in FormData', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const dialog = screen.getByRole('dialog')
      const nameInput = within(dialog).getByLabelText(/name/i)
      const urlInput = within(dialog).getByLabelText(/url/i)
      fireEvent.change(nameInput, { target: { value: 'Verification App' } })
      fireEvent.change(urlInput, { target: { value: 'https://verification.com' } })

      const hourlyBtns = screen.getAllByText('Hourly')
      fireEvent.click(hourlyBtns[1])

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
        const method = init?.method || 'GET'
        if (typeof input === 'string') {
          if (input === '/api/apps' && method === 'POST') {
            return Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve({
                  id: 5,
                  name: 'Verification App',
                  url: 'https://verification.com',
                  description: null,
                  status: 'active',
                  logo_path: null,
                  tags: [],
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                  backup_schedule: null,
                  verification_schedule: '0 * * * *',
                }),
            } as Response)
          }
          if (input === '/api/apps' && method === 'GET') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve(mockAppsRaw),
            } as Response)
          }
          if (input === '/api/storage-targets') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve([]),
            } as Response)
          }
        }
        return Promise.reject(new Error(`Unexpected fetch: ${input}`))
      })

      const saveBtn = screen.getByRole('button', { name: /save app/i })
      fireEvent.click(saveBtn)

      await waitFor(() => {
        expect(screen.queryByText('Add App')).not.toBeInTheDocument()
      })

      const [, options] = fetchSpy.mock.calls.find(
        ([url, init]) => url === '/api/apps' && init?.method === 'POST',
      )!

      const formData = options?.body as FormData
      expect(formData.get('verification_schedule')).toBe('0 * * * *')
    })
  })
})
