import type { StorageTarget, StorageTargetResponse } from '@/types'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route as storageTargetsRouteConfig } from '.'
import { Route as authLayoutRoute, RootLayout } from '../../_auth'

if (typeof window !== 'undefined' && !window.PointerEvent) {
  class MockPointerEvent extends Event {
    button: number
    ctrlKey: boolean
    constructor(type: string, props: Record<string, unknown> = {}) {
      super(type, props)
      this.button = (props.button as number) || 0
      this.ctrlKey = (props.ctrlKey as boolean) || false
    }
  }
  window.PointerEvent = MockPointerEvent as unknown as typeof PointerEvent
}

if (typeof window !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn()
}

const mockGetSession = vi.fn()

vi.mock(
  import('@/lib/auth-client'),
  () =>
    ({
      authClient: {
        getSession: () => mockGetSession(),
        signOut: () => Promise.resolve(),
      },
      useSession: () => ({ data: null, isPending: false }),
    }) as unknown as Partial<typeof import('@/lib/auth-client')>,
)

const mockTargetsRaw: StorageTargetResponse[] = [
  {
    id: 1,
    name: 'Production S3',
    type: 's3',
    status: 'active',
    description: 'Main production backups bucket',
    created_at: '2026-06-18T10:00:00.000Z',
    updated_at: '2026-06-18T10:00:00.000Z',
    deleted_at: null,
    s3_endpoint: 'https://s3.us-east-1.amazonaws.com',
    s3_region: 'us-east-1',
    s3_bucket: 'prod-backups',
    s3_access_key: '****AKIA',
    s3_secret_key: '****secret',
    s3_path: '/db',
    local_path: null,
    sftp_host: null,
    sftp_port: null,
    sftp_username: null,
    sftp_private_key: null,
    sftp_path: null,
  },
  {
    id: 2,
    name: 'Local Backup Storage',
    type: 'local',
    status: 'inactive',
    description: 'Local directory on the backup server',
    created_at: '2026-06-17T09:00:00.000Z',
    updated_at: '2026-06-17T09:00:00.000Z',
    deleted_at: null,
    s3_endpoint: null,
    s3_region: null,
    s3_bucket: null,
    s3_path: null,
    local_path: '/mnt/backups',
    sftp_host: null,
    sftp_port: null,
    sftp_username: null,
    sftp_path: null,
  },
  {
    id: 3,
    name: 'Offsite SFTP',
    type: 'sftp',
    status: 'active',
    description: 'SFTP storage at secure datacenter',
    created_at: '2026-06-16T08:00:00.000Z',
    updated_at: '2026-06-16T08:00:00.000Z',
    deleted_at: null,
    s3_endpoint: null,
    s3_region: null,
    s3_bucket: null,
    s3_path: null,
    local_path: null,
    sftp_host: 'sftp.secure.com',
    sftp_port: 2222,
    sftp_username: 'backup_user',
    sftp_private_key: '****PEM',
    sftp_password: '••••••••',
    sftp_path: 'var/backups',
  },
]

function renderStorageTargetsRoute({
  targets = [],
  delay = 0,
  shouldFail = false,
}: { targets?: StorageTargetResponse[]; delay?: number; shouldFail?: boolean } = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string' && input === '/api/storage-targets') {
      return new Promise((resolve) => {
        setTimeout(() => {
          if (shouldFail) {
            resolve({
              ok: false,
              status: 500,
              statusText: 'Internal Server Error',
            } as Response)
          } else {
            resolve({
              ok: true,
              json: () => Promise.resolve(targets),
            } as Response)
          }
        }, delay)
      })
    }
    return Promise.reject(new Error(`Unexpected fetch: ${input}`))
  })

  mockGetSession.mockResolvedValue({
    data: {
      session: { id: 'session-id' },
      user: { name: 'Test User', email: 'test@example.com' },
    },
  })

  const rootRoute = createRootRoute({
    component: Outlet,
  })

  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    pendingComponent: authLayoutRoute.options.pendingComponent,
    component: RootLayout,
  })

  const loaderFn = storageTargetsRouteConfig.options.loader as () => Promise<{
    targetsPromise: Promise<StorageTarget[]>
  }>
  const componentFn = storageTargetsRouteConfig.options.component as never
  const errorComponentFn = storageTargetsRouteConfig.options.errorComponent as never

  const storageTargetsTestRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/storage-targets',
    loader: loaderFn,
    component: componentFn,
    errorComponent: errorComponentFn,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login Page</div>,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([storageTargetsTestRoute]),
    loginRoute,
  ])

  const history = createMemoryHistory({
    initialEntries: ['/storage-targets'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('Storage Targets Route Page States', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders loading skeleton while fetching targets', async () => {
    renderStorageTargetsRoute({ delay: 1000 })

    const heading = await screen.findByRole('heading', { name: 'Storage Targets' })
    expect(heading).toBeInTheDocument()

    const skeletons = document.querySelectorAll('[data-slot="skeleton"]')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders empty state when no targets exist', async () => {
    renderStorageTargetsRoute({ targets: [] })

    expect(await screen.findByText(/No Storage Targets found/i)).toBeInTheDocument()
  })

  it('renders error state when fetch fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderStorageTargetsRoute({ shouldFail: true })

    expect(await screen.findByText(/Failed to load Storage Targets/i)).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})

describe('Storage Targets Table and Columns', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders table headers and rows with correct data', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    // Check Headers
    expect(await screen.findByText('Name')).toBeInTheDocument()
    expect(screen.getByText('Type')).toBeInTheDocument()
    expect(screen.getByText('Status')).toBeInTheDocument()
    expect(screen.getByText('Location')).toBeInTheDocument()
    expect(screen.getByText('Description')).toBeInTheDocument()

    // Check Rows (Names)
    expect(screen.getByText('Production S3')).toBeInTheDocument()
    expect(screen.getByText('Local Backup Storage')).toBeInTheDocument()
    expect(screen.getByText('Offsite SFTP')).toBeInTheDocument()

    // Check Descriptions
    expect(screen.getByText('Main production backups bucket')).toBeInTheDocument()
    expect(screen.getByText('Local directory on the backup server')).toBeInTheDocument()
    expect(screen.getByText('SFTP storage at secure datacenter')).toBeInTheDocument()

    // Check Badges for Type
    expect(screen.getByText('S3')).toBeInTheDocument()
    expect(screen.getByText('Local')).toBeInTheDocument()
    expect(screen.getByText('SFTP')).toBeInTheDocument()

    // Check Badges for Status
    const activeBadges = screen.getAllByText('Active')
    expect(activeBadges).toHaveLength(2)
    expect(screen.getByText('Inactive')).toBeInTheDocument()

    // Check Computed Locations
    expect(screen.getByText('s3.us-east-1.amazonaws.com/prod-backups')).toBeInTheDocument()
    expect(screen.getByText('/mnt/backups')).toBeInTheDocument()
    expect(screen.getByText('sftp.secure.com:2222/var/backups')).toBeInTheDocument()
  })

  it('searches targets by name', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()
    expect(screen.getByText('Local Backup Storage')).toBeInTheDocument()
    expect(screen.getByText('Offsite SFTP')).toBeInTheDocument()

    const searchInput = screen.getByPlaceholderText(/search/i)

    act(() => {
      fireEvent.change(searchInput, { target: { value: 'Production' } })
    })
    expect(screen.getByText('Production S3')).toBeInTheDocument()
    expect(screen.queryByText('Local Backup Storage')).not.toBeInTheDocument()
    expect(screen.queryByText('Offsite SFTP')).not.toBeInTheDocument()

    act(() => {
      fireEvent.change(searchInput, { target: { value: 'local' } })
    })
    expect(screen.getByText('Local Backup Storage')).toBeInTheDocument()
    expect(screen.queryByText('Production S3')).not.toBeInTheDocument()
    expect(screen.queryByText('Offsite SFTP')).not.toBeInTheDocument()
  })

  it('sorts rows by type when clicking Type column header', async () => {
    const { container } = renderStorageTargetsRoute({ targets: mockTargetsRaw })

    await screen.findByText('Production S3')

    const typeHeader = screen.getByRole('button', { name: 'Type' })
    fireEvent.click(typeHeader)

    const rows = container.querySelectorAll('tbody tr')
    expect(rows[0]).toHaveTextContent('Local Backup Storage')
    expect(rows[1]).toHaveTextContent('Production S3')
    expect(rows[2]).toHaveTextContent('Offsite SFTP')
  })

  it('sorts rows by status when clicking Status column header', async () => {
    const { container } = renderStorageTargetsRoute({ targets: mockTargetsRaw })

    await screen.findByText('Production S3')

    const statusHeader = screen.getByRole('button', { name: 'Status' })
    fireEvent.click(statusHeader)

    const rows = container.querySelectorAll('tbody tr')
    expect(rows[0]).toHaveTextContent('Production S3')
    expect(rows[1]).toHaveTextContent('Offsite SFTP')
    expect(rows[2]).toHaveTextContent('Local Backup Storage')
  })
})

describe('Create Storage Target Modal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('opens create modal when clicking "Add Target"', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    // Wait for data to load
    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    // Click "Add Target" button
    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    // Verify modal is open
    expect(screen.getByRole('heading', { name: 'Add Target' })).toBeInTheDocument()

    // Check fields are present
    expect(screen.getByLabelText(/^name$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/description/i)).toBeInTheDocument()
    expect(screen.getByText('Status', { selector: 'label' })).toBeInTheDocument()
    expect(screen.getByLabelText(/path/i)).toBeInTheDocument()

    // Cancel modal
    const cancelBtn = screen.getByRole('button', { name: /cancel/i })
    fireEvent.click(cancelBtn)

    // Wait for modal to close
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Add Target' })).not.toBeInTheDocument()
    })
  })

  it('validates required fields on submit', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    expect(screen.getByRole('heading', { name: 'Add Target' })).toBeInTheDocument()

    const saveBtn = screen.getByRole('button', { name: /save target/i })
    fireEvent.click(saveBtn)

    expect(await screen.findByText('Name is required')).toBeInTheDocument()
    expect(screen.getByText('Path is required')).toBeInTheDocument()
  })

  it('submits create storage target form successfully', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    // Fill the fields
    const nameInput = screen.getByLabelText(/^name$/i)
    const descInput = screen.getByLabelText(/description/i)
    const pathInput = screen.getByLabelText(/path/i)

    fireEvent.change(nameInput, { target: { value: 'New Local Target' } })
    fireEvent.change(descInput, { target: { value: 'New description' } })
    fireEvent.change(pathInput, { target: { value: '/mnt/new' } })

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string' && input === '/api/storage-targets') {
        if (method === 'POST') {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                id: 4,
                name: 'New Local Target',
                type: 'local',
                status: 'active',
                description: 'New description',
                local_path: '/mnt/new',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                deleted_at: null,
              }),
          } as Response)
        }
        if (method === 'GET') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockTargetsRaw),
          } as Response)
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const saveBtn = screen.getByRole('button', { name: /save target/i })
    fireEvent.click(saveBtn)

    // Wait for modal to close
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Add Target' })).not.toBeInTheDocument()
    })

    // Verify correct payload was posted
    const [, options] = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/storage-targets' && init?.method === 'POST',
    )!

    expect(options?.method).toBe('POST')
    expect(options?.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(options?.body as string)).toEqual({
      name: 'New Local Target',
      type: 'local',
      status: 'active',
      description: 'New description',
      local_path: '/mnt/new',
    })
  })

  it('displays validation errors from server', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    const nameInput = screen.getByLabelText(/^name$/i)
    const pathInput = screen.getByLabelText(/path/i)

    fireEvent.change(nameInput, { target: { value: 'Duplicate Target' } })
    fireEvent.change(pathInput, { target: { value: '/mnt/duplicate' } })

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string' && input === '/api/storage-targets') {
        if (method === 'POST') {
          return Promise.resolve({
            ok: false,
            status: 400,
            json: () =>
              Promise.resolve({
                status: 'error',
                message: 'Storage target name must be unique',
                fieldErrors: {
                  name: ['Storage target name must be unique'],
                },
              }),
          } as Response)
        }
        if (method === 'GET') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockTargetsRaw),
          } as Response)
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const saveBtn = screen.getByRole('button', { name: /save target/i })
    fireEvent.click(saveBtn)

    // Check error display
    expect(await screen.findByText('Storage target name must be unique')).toBeInTheDocument()
  })

  it('renders type selector first and toggles fields conditionally', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })
    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    // Verify type select is present
    const typeLabel = screen.getByText('Type', { selector: 'label' })
    expect(typeLabel).toBeInTheDocument()

    // By default, type is Local, so Path field should be visible
    expect(screen.getByLabelText(/path/i)).toBeInTheDocument()
    // S3/SFTP fields should not be visible initially
    expect(screen.queryByLabelText(/endpoint/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/host/i)).not.toBeInTheDocument()

    // Toggle Type selector to S3
    const typeSelectTrigger = screen.getByRole('combobox', { name: /type/i })
    fireEvent.click(typeSelectTrigger)

    const s3Option = await screen.findByRole('option', { name: 'S3' })
    fireEvent.click(s3Option)

    // Verify S3 fields are visible, and Local field is gone
    expect(await screen.findByLabelText(/endpoint/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/bucket/i)).toBeInTheDocument()

    // Sensitive fields should be type="password"
    const accessKeyInput = screen.getByLabelText(/access key/i)
    const secretKeyInput = screen.getByLabelText(/secret key/i)
    expect(accessKeyInput).toHaveAttribute('type', 'password')
    expect(secretKeyInput).toHaveAttribute('type', 'password')

    // Toggle Type selector to SFTP
    const s3TypeTrigger = await screen.findByRole('combobox', { name: /type/i })
    fireEvent.click(s3TypeTrigger)

    const sftpOption = await screen.findByRole('option', { name: 'SFTP' })
    fireEvent.click(sftpOption)

    // Verify SFTP fields are visible
    expect(await screen.findByLabelText(/host/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/port/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/username/i)).toBeInTheDocument()

    const privateKeyInput = screen.getByLabelText(/private key/i)
    expect(privateKeyInput.tagName.toLowerCase()).toBe('textarea')
  })

  it('resets fields when changing storage target type', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })
    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    const pathInput = screen.getByLabelText(/path/i)
    fireEvent.change(pathInput, { target: { value: '/mnt/some-path' } })
    expect(pathInput).toHaveValue('/mnt/some-path')

    // Change type to S3
    const typeSelectTrigger = screen.getByRole('combobox', { name: /type/i })
    fireEvent.click(typeSelectTrigger)
    const s3Option = await screen.findByRole('option', { name: 'S3' })
    fireEvent.click(s3Option)

    // Change type back to Local
    const s3TypeTrigger = await screen.findByRole('combobox', { name: /type/i })
    fireEvent.click(s3TypeTrigger)
    const localOption = await screen.findByRole('option', { name: 'Local' })
    fireEvent.click(localOption)

    // Path input should be empty now
    const resetPathInput = screen.getByLabelText(/path/i)
    expect(resetPathInput).toHaveValue('')
  })

  it('validates S3 required fields', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })
    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    // Change type to S3
    const typeSelectTrigger = screen.getByRole('combobox', { name: /type/i })
    fireEvent.click(typeSelectTrigger)
    const s3Option = await screen.findByRole('option', { name: 'S3' })
    fireEvent.click(s3Option)

    // Submit the form
    const saveBtn = screen.getByRole('button', { name: /save target/i })
    fireEvent.click(saveBtn)

    // Should see S3 validation errors
    expect(await screen.findByText('Name is required')).toBeInTheDocument()
    expect(screen.getByText('Endpoint is required')).toBeInTheDocument()
    expect(screen.getByText('Bucket is required')).toBeInTheDocument()
    expect(screen.getByText('Access Key is required')).toBeInTheDocument()
    expect(screen.getByText('Secret Key is required')).toBeInTheDocument()

    // Test invalid URL validation for endpoint
    const endpointInput = screen.getByLabelText(/endpoint/i)
    fireEvent.change(endpointInput, { target: { value: 'not-a-url' } })
    expect(await screen.findByText('Endpoint must be a valid URL')).toBeInTheDocument()
  })

  it('validates SFTP required fields', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })
    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    // Change type to SFTP
    const typeSelectTrigger = screen.getByRole('combobox', { name: /type/i })
    fireEvent.click(typeSelectTrigger)
    const sftpOption = await screen.findByRole('option', { name: 'SFTP' })
    fireEvent.click(sftpOption)

    // Submit form
    const saveBtn = screen.getByRole('button', { name: /save target/i })
    fireEvent.click(saveBtn)

    // Should see SFTP validation errors
    expect(await screen.findByText('Name is required')).toBeInTheDocument()
    expect(screen.getByText('Host is required')).toBeInTheDocument()
    expect(screen.getByText('Username is required')).toBeInTheDocument()
    expect(
      screen.getAllByText('At least one of password or private key is required')[0],
    ).toBeInTheDocument()
    expect(screen.getByText('Path is required')).toBeInTheDocument()

    // Test invalid port validation
    const portInput = screen.getByLabelText(/port/i)
    fireEvent.change(portInput, { target: { value: '999999' } })
    expect(
      await screen.findByText('Port must be a valid integer between 1 and 65535'),
    ).toBeInTheDocument()
  })

  it('submits create S3 storage target form successfully', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })
    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    // Change type to S3
    const typeSelectTrigger = screen.getByRole('combobox', { name: /type/i })
    fireEvent.click(typeSelectTrigger)
    const s3Option = await screen.findByRole('option', { name: 'S3' })
    fireEvent.click(s3Option)

    // Fill the fields
    const nameInput = await screen.findByLabelText(/^name$/i)
    const endpointInput = screen.getByLabelText(/endpoint/i)
    const bucketInput = screen.getByLabelText(/bucket/i)
    const accessKeyInput = screen.getByLabelText(/access key/i)
    const secretKeyInput = screen.getByLabelText(/secret key/i)

    fireEvent.change(nameInput, { target: { value: 'New S3 Target' } })
    fireEvent.change(endpointInput, { target: { value: 'https://s3.custom.com' } })
    fireEvent.change(bucketInput, { target: { value: 'my-custom-bucket' } })
    fireEvent.change(accessKeyInput, { target: { value: 'my-access-key' } })
    fireEvent.change(secretKeyInput, { target: { value: 'my-secret-key' } })

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string' && input === '/api/storage-targets') {
        if (method === 'POST') {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                id: 5,
                name: 'New S3 Target',
                type: 's3',
                status: 'active',
                description: '',
                s3_endpoint: 'https://s3.custom.com',
                s3_bucket: 'my-custom-bucket',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                deleted_at: null,
              }),
          } as Response)
        }
        if (method === 'GET') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockTargetsRaw),
          } as Response)
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const saveBtn = screen.getByRole('button', { name: /save target/i })
    fireEvent.click(saveBtn)

    // Wait for modal to close
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Add Target' })).not.toBeInTheDocument()
    })

    // Verify correct payload was posted
    const [, options] = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/storage-targets' && init?.method === 'POST',
    )!

    expect(options?.method).toBe('POST')
    expect(JSON.parse(options?.body as string)).toEqual({
      name: 'New S3 Target',
      type: 's3',
      status: 'active',
      description: '',
      s3_endpoint: 'https://s3.custom.com',
      s3_bucket: 'my-custom-bucket',
      s3_access_key: 'my-access-key',
      s3_secret_key: 'my-secret-key',
    })
  })

  it('submits create SFTP storage target form successfully', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })
    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    // Change type to SFTP
    const typeSelectTrigger = screen.getByRole('combobox', { name: /type/i })
    fireEvent.click(typeSelectTrigger)
    const sftpOption = await screen.findByRole('option', { name: 'SFTP' })
    fireEvent.click(sftpOption)

    // Fill the fields
    const nameInput = await screen.findByLabelText(/^name$/i)
    const hostInput = screen.getByLabelText(/host/i)
    const usernameInput = screen.getByLabelText(/username/i)
    const privateKeyInput = screen.getByLabelText(/private key/i)
    const pathInput = screen.getByLabelText(/path/i)

    fireEvent.change(nameInput, { target: { value: 'New SFTP Target' } })
    fireEvent.change(hostInput, { target: { value: 'sftp.server.com' } })
    fireEvent.change(usernameInput, { target: { value: 'sftpuser' } })
    fireEvent.change(privateKeyInput, { target: { value: 'PEM private key' } })
    fireEvent.change(pathInput, { target: { value: '/var/www' } })

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string' && input === '/api/storage-targets') {
        if (method === 'POST') {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                id: 6,
                name: 'New SFTP Target',
                type: 'sftp',
                status: 'active',
                description: '',
                sftp_host: 'sftp.server.com',
                sftp_port: 22,
                sftp_username: 'sftpuser',
                sftp_path: '/var/www',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                deleted_at: null,
              }),
          } as Response)
        }
        if (method === 'GET') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockTargetsRaw),
          } as Response)
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    const saveBtn = screen.getByRole('button', { name: /save target/i })
    fireEvent.click(saveBtn)

    // Wait for modal to close
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Add Target' })).not.toBeInTheDocument()
    })

    // Verify correct payload was posted
    const [, options] = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/storage-targets' && init?.method === 'POST',
    )!

    expect(options?.method).toBe('POST')
    expect(JSON.parse(options?.body as string)).toEqual({
      name: 'New SFTP Target',
      type: 'sftp',
      status: 'active',
      description: '',
      sftp_host: 'sftp.server.com',
      sftp_port: 22,
      sftp_username: 'sftpuser',
      sftp_private_key: 'PEM private key',
      sftp_path: '/var/www',
    })
  })
})

describe('Edit Storage Target Modal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('opens edit modal pre-filled with target data when clicking Edit row action', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const editBtn = await screen.findByText('Edit')
    fireEvent.click(editBtn)

    expect(screen.getByRole('heading', { name: 'Edit Target' })).toBeInTheDocument()

    const nameInput = screen.getByLabelText(/^name$/i) as HTMLInputElement
    expect(nameInput.value).toBe('Production S3')
  })

  it('disables type selector in edit mode', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const editBtn = await screen.findByText('Edit')
    fireEvent.click(editBtn)

    expect(screen.getByRole('heading', { name: 'Edit Target' })).toBeInTheDocument()

    const typeSelectTrigger = screen.getByRole('combobox', { name: /type/i })
    expect(typeSelectTrigger).toBeDisabled()
  })

  it('shows masked placeholders for S3 secret fields in edit mode', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const editBtn = await screen.findByText('Edit')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[2], { button: 0 })

    const editBtn = await screen.findByText('Edit')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const editBtn = await screen.findByText('Edit')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const editBtn = await screen.findByText('Edit')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const editBtn = await screen.findByText('Edit')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const menuDeleteBtn = await screen.findByText('Delete')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const menuDeleteBtn = await screen.findByText('Delete')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const menuDeleteBtn = await screen.findByText('Delete')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const menuDeleteBtn = await screen.findByText('Delete')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const testBtn = await screen.findByText('Test Connection')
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

    // Open menu and click Test Connection
    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const testBtn = await screen.findByText('Test Connection')
    fireEvent.click(testBtn)

    // Reopen the menu while request is still pending (controlled promise)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    const reopenBtn = screen.getAllByRole('button', { name: /open menu/i })[0]
    fireEvent.pointerDown(reopenBtn, { button: 0 })

    // The Test Connection menu item should be disabled while loading
    const testConnItem = await screen.findByText('Test Connection')
    const menuItem = testConnItem.closest('[role="menuitem"]')
    expect(menuItem).toHaveAttribute('data-disabled', '')

    // Resolve the request
    await act(async () => {
      resolveTestRequest!({
        ok: true,
        json: () =>
          Promise.resolve({ success: true, message: "Connected to S3 bucket 'prod-backups'" }),
      } as Response)
    })

    // After the request completes, loading should be cleared
    // Reopen menu again to verify loading state is gone
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    const reopenBtn2 = screen.getAllByRole('button', { name: /open menu/i })[0]
    fireEvent.pointerDown(reopenBtn2, { button: 0 })

    const testConnItem2 = await screen.findByText('Test Connection')
    const menuItem2 = testConnItem2.closest('[role="menuitem"]')
    expect(menuItem2).not.toHaveAttribute('data-disabled')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const testBtn = await screen.findByText('Test Connection')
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

    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    const testBtn = await screen.findByText('Test Connection')
    fireEvent.click(testBtn)

    expect(await screen.findByText('Storage target not found')).toBeInTheDocument()
  })
})
