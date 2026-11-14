import { fireEvent, screen, waitFor, act } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderStorageTargetsRoute, mockTargetsRaw } from './-storage-targets-test-utils'

describe('Edit Storage Target Modal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('opens edit modal pre-filled with target data when clicking Edit row action', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const editBtn = screen.getAllByRole('button', { name: 'Edit' })[0]
    fireEvent.click(editBtn)

    expect(screen.getByRole('heading', { name: 'Edit Target' })).toBeInTheDocument()

    const nameInput = screen.getByLabelText(/^name$/i) as HTMLInputElement
    expect(nameInput.value).toBe('Production S3')
  })

  it('disables type selector in edit mode', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const editBtn = screen.getAllByRole('button', { name: 'Edit' })[0]
    fireEvent.click(editBtn)

    expect(screen.getByRole('heading', { name: 'Edit Target' })).toBeInTheDocument()

    const typeSelectTrigger = screen.getByRole('combobox', { name: /type/i })
    expect(typeSelectTrigger).toBeDisabled()
  })

  it('shows masked placeholders for S3 secret fields in edit mode', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const editBtn = screen.getAllByRole('button', { name: 'Edit' })[0]
    fireEvent.click(editBtn)

    expect(screen.getByRole('heading', { name: 'Edit Target' })).toBeInTheDocument()

    const accessKeyInput = screen.getByLabelText(/access key/i)
    expect(accessKeyInput).toHaveAttribute('placeholder', '****AKIA')
    expect(accessKeyInput).toHaveValue('')

    const secretKeyInput = screen.getByLabelText(/secret key/i)
    expect(secretKeyInput).toHaveAttribute('placeholder', '****secret')
    expect(secretKeyInput).toHaveValue('')
  })

  it('shows masked placeholder for SFTP private key in edit mode', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Offsite SFTP')).toBeInTheDocument()

    const editBtn = screen.getAllByRole('button', { name: 'Edit' })[2]
    fireEvent.click(editBtn)

    expect(screen.getByRole('heading', { name: 'Edit Target' })).toBeInTheDocument()

    const privateKeyInput = screen.getByLabelText(/private key/i)
    expect(privateKeyInput).toHaveAttribute('placeholder', '****PEM')
    expect(privateKeyInput).toHaveValue('')

    const passwordInput = screen.getByLabelText(/^password$/i)
    expect(passwordInput).toHaveAttribute('placeholder', '••••••••')
    expect(passwordInput).toHaveValue('')
  })

  it('submits edit with blank secrets preserving existing values', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const editBtn = screen.getAllByRole('button', { name: 'Edit' })[0]
    fireEvent.click(editBtn)

    expect(screen.getByRole('heading', { name: 'Edit Target' })).toBeInTheDocument()

    const nameInput = screen.getByLabelText(/^name$/i) as HTMLInputElement
    fireEvent.change(nameInput, { target: { value: 'Renamed S3' } })

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string' && input === '/api/storage-targets/1') {
        if (method === 'PUT') {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                id: 1,
                name: 'Renamed S3',
                type: 's3',
                status: 'active',
                description: 'Main production backups bucket',
                created_at: '2026-06-18T10:00:00.000Z',
                updated_at: '2026-06-18T10:00:00.000Z',
                deleted_at: null,
                s3_endpoint: 's3.us-east-1.amazonaws.com',
                s3_region: 'us-east-1',
                s3_bucket: 'prod-backups',
                s3_path: '/db',
                local_path: null,
                sftp_host: null,
                sftp_port: null,
                sftp_username: null,
                sftp_private_key: null,
                sftp_path: null,
              }),
          } as Response)
        }
      }
      if (input === '/api/storage-targets' && method === 'GET') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockTargetsRaw),
        } as Response)
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const saveBtn = screen.getByRole('button', { name: /save target/i })
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Edit Target' })).not.toBeInTheDocument()
    })

    const [, options] = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/storage-targets/1' && init?.method === 'PUT',
    )!

    const body = JSON.parse(options?.body as string)
    expect(body.name).toBe('Renamed S3')
    expect(body.s3_access_key).toBeUndefined()
    expect(body.s3_secret_key).toBeUndefined()
  })

  it('submits edit with new secret values overwriting existing', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const editBtn = screen.getAllByRole('button', { name: 'Edit' })[0]
    fireEvent.click(editBtn)

    expect(screen.getByRole('heading', { name: 'Edit Target' })).toBeInTheDocument()

    const accessKeyInput = screen.getByLabelText(/access key/i)
    fireEvent.change(accessKeyInput, { target: { value: 'new-access-key' } })

    const secretKeyInput = screen.getByLabelText(/secret key/i)
    fireEvent.change(secretKeyInput, { target: { value: 'new-secret-key' } })

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string' && input === '/api/storage-targets/1') {
        if (method === 'PUT') {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                id: 1,
                name: 'Production S3',
                type: 's3',
                status: 'active',
                description: 'Main production backups bucket',
                created_at: '2026-06-18T10:00:00.000Z',
                updated_at: '2026-06-18T10:00:00.000Z',
                deleted_at: null,
                s3_endpoint: 's3.us-east-1.amazonaws.com',
                s3_region: 'us-east-1',
                s3_bucket: 'prod-backups',
                s3_path: '/db',
                local_path: null,
                sftp_host: null,
                sftp_port: null,
                sftp_username: null,
                sftp_private_key: null,
                sftp_path: null,
              }),
          } as Response)
        }
      }
      if (input === '/api/storage-targets' && method === 'GET') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockTargetsRaw),
        } as Response)
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const saveBtn = screen.getByRole('button', { name: /save target/i })
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Edit Target' })).not.toBeInTheDocument()
    })

    const [, options] = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/storage-targets/1' && init?.method === 'PUT',
    )!

    const body = JSON.parse(options?.body as string)
    expect(body.s3_access_key).toBe('new-access-key')
    expect(body.s3_secret_key).toBe('new-secret-key')
  })

  it('displays error state on failed update', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const editBtn = screen.getAllByRole('button', { name: 'Edit' })[0]
    fireEvent.click(editBtn)

    expect(screen.getByRole('heading', { name: 'Edit Target' })).toBeInTheDocument()

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string' && input === '/api/storage-targets/1') {
        if (method === 'PUT') {
          return Promise.resolve({
            ok: false,
            status: 400,
            json: () =>
              Promise.resolve({
                message: 'Storage target name must be unique',
                fieldErrors: {
                  name: ['Storage target name must be unique'],
                },
              }),
          } as Response)
        }
      }
      if (input === '/api/storage-targets' && method === 'GET') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockTargetsRaw),
        } as Response)
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const saveBtn = screen.getByRole('button', { name: /save target/i })
    fireEvent.click(saveBtn)

    expect(await screen.findByText('Storage target name must be unique')).toBeInTheDocument()
  })
})

describe('Delete Storage Target', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('opens delete confirmation dialog when clicking Delete in row actions', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const menuDeleteBtn = screen.getAllByRole('button', { name: 'Delete' })[0]
    fireEvent.click(menuDeleteBtn)

    expect(screen.getByText('Delete Storage Target')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Are you sure you want to delete "Production S3"? This action cannot be undone.',
      ),
    ).toBeInTheDocument()
  })

  it('sends DELETE request on confirm and closes dialog', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const menuDeleteBtn = screen.getAllByRole('button', { name: 'Delete' })[0]
    fireEvent.click(menuDeleteBtn)

    expect(screen.getByText('Delete Storage Target')).toBeInTheDocument()

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string') {
        if (input === '/api/storage-targets/1' && method === 'DELETE') {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({}) } as Response)
        }
        if (input === '/api/storage-targets' && method === 'GET') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockTargetsRaw),
          } as Response)
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const confirmBtn = screen.getByRole('button', { name: /^delete$/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(screen.queryByText('Delete Storage Target')).not.toBeInTheDocument()
    })

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/storage-targets/1',
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('closes dialog when cancelling', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const menuDeleteBtn = screen.getAllByRole('button', { name: 'Delete' })[0]
    fireEvent.click(menuDeleteBtn)

    expect(screen.getByText('Delete Storage Target')).toBeInTheDocument()

    const cancelBtn = screen.getByRole('button', { name: /cancel/i })
    fireEvent.click(cancelBtn)

    await waitFor(() => {
      expect(screen.queryByText('Delete Storage Target')).not.toBeInTheDocument()
    })
  })

  it('shows error in dialog on API failure', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const menuDeleteBtn = screen.getAllByRole('button', { name: 'Delete' })[0]
    fireEvent.click(menuDeleteBtn)

    expect(screen.getByText('Delete Storage Target')).toBeInTheDocument()

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string') {
        if (input === '/api/storage-targets/1' && method === 'DELETE') {
          return Promise.resolve({
            ok: false,
            status: 404,
            json: () => Promise.resolve({ message: 'Storage target not found' }),
          } as Response)
        }
        if (input === '/api/storage-targets' && method === 'GET') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockTargetsRaw),
          } as Response)
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const confirmBtn = screen.getByRole('button', { name: /^delete$/i })
    fireEvent.click(confirmBtn)

    expect(await screen.findByText('Storage target not found')).toBeInTheDocument()
  })
})

describe('Test Connection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('calls test endpoint when clicking "Test Connection" row action', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string') {
        if (input === '/api/storage-targets' && method === 'GET') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockTargetsRaw),
          } as Response)
        }
        if (input === '/api/storage-targets/1/test' && method === 'POST') {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({ success: true, message: "Connected to S3 bucket 'prod-backups'" }),
          } as Response)
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const testBtn = screen.getAllByRole('button', { name: /test connection/i })[0]
    fireEvent.click(testBtn)

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/storage-targets/1/test',
        expect.objectContaining({ method: 'POST' }),
      )
    })
  })

  it('shows loading state on the action item while request is in progress', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    let resolveTestRequest: (value: Response) => void
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string') {
        if (input === '/api/storage-targets' && method === 'GET') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockTargetsRaw),
          } as Response)
        }
        if (input === '/api/storage-targets/1/test' && method === 'POST') {
          return new Promise((resolve) => {
            resolveTestRequest = resolve
          })
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const testBtn = screen.getAllByRole('button', { name: /test connection/i })[0]
    fireEvent.click(testBtn)

    await waitFor(() => {
      const pendingBtn = screen.getAllByRole('button', { name: /testing connection/i })[0]
      expect(pendingBtn).toBeDisabled()
    })

    await act(async () => {
      resolveTestRequest!({
        ok: true,
        json: () =>
          Promise.resolve({ success: true, message: "Connected to S3 bucket 'prod-backups'" }),
      } as Response)
    })

    await waitFor(() => {
      const activeBtn = screen.getAllByRole('button', { name: /test connection/i })[0]
      expect(activeBtn).toBeEnabled()
    })
  })

  it('shows success toast when test connection succeeds', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string') {
        if (input === '/api/storage-targets' && method === 'GET') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockTargetsRaw),
          } as Response)
        }
        if (input === '/api/storage-targets/1/test' && method === 'POST') {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({ success: true, message: "Connected to S3 bucket 'prod-backups'" }),
          } as Response)
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const testBtn = screen.getAllByRole('button', { name: /test connection/i })[0]
    fireEvent.click(testBtn)

    expect(await screen.findByText("Connected to S3 bucket 'prod-backups'")).toBeInTheDocument()
  })

  it('shows error toast when test connection fails', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string') {
        if (input === '/api/storage-targets' && method === 'GET') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockTargetsRaw),
          } as Response)
        }
        if (input === '/api/storage-targets/1/test' && method === 'POST') {
          return Promise.resolve({
            ok: false,
            status: 404,
            json: () => Promise.resolve({ message: 'Storage target not found' }),
          } as Response)
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const testBtn = screen.getAllByRole('button', { name: /test connection/i })[0]
    fireEvent.click(testBtn)

    expect(await screen.findByText('Storage target not found')).toBeInTheDocument()
  })
})
