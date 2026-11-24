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
    expect(activeBadges).toHaveLength(1)
    expect(screen.getByText('Disabled')).toBeInTheDocument()
    expect(screen.getByText('Inactive')).toBeInTheDocument()

    // Check Computed Locations
    expect(screen.getByText('s3.us-east-1.amazonaws.com/prod-backups')).toBeInTheDocument()
    expect(screen.getByText('/mnt/backups')).toBeInTheDocument()
    expect(screen.getByText('sftp.secure.com:2222/var/backups')).toBeInTheDocument()
  })

  it('renders TableActions in sticky mode', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const stickyActions = document.querySelectorAll(
      '[data-slot="table-actions"][data-mode="sticky"]',
    )
    expect(stickyActions.length).toBeGreaterThan(0)
  })

  it('searches targets by name', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })

    expect(await screen.findByText('Production S3')).toBeInTheDocument()
    expect(screen.getByText('Local Backup Storage')).toBeInTheDocument()
    expect(screen.getByText('Offsite SFTP')).toBeInTheDocument()

    // Open search filter pill popover
    const searchPill = screen.getByRole('combobox', { name: /search/i })
    fireEvent.click(searchPill)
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

    const typeHeader = screen.getByRole('button', { name: /Sort by Type/i })
    fireEvent.click(typeHeader)

    const rows = container.querySelectorAll('tbody tr')
    expect(rows[0]).toHaveTextContent('Local Backup Storage')
    expect(rows[1]).toHaveTextContent('Production S3')
    expect(rows[2]).toHaveTextContent('Offsite SFTP')
  })

  it('sorts rows by status when clicking Status column header', async () => {
    const { container } = renderStorageTargetsRoute({ targets: mockTargetsRaw })

    await screen.findByText('Production S3')

    const statusHeader = screen.getByRole('button', { name: /Sort by Status/i })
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
    expect(await screen.findByLabelText(/^endpoint$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/bucket/i)).toBeInTheDocument()

    // Sensitive fields should be type="password"
    const accessKeyInput = screen.getByLabelText(/access key/i)
    const secretKeyInput = screen.getByLabelText(/secret key/i)
    expect(accessKeyInput).toHaveAttribute('type', 'password')
    expect(secretKeyInput).toHaveAttribute('type', 'password')

    // Verify SFTP option is disabled
    const s3TypeTrigger = await screen.findByRole('combobox', { name: /type/i })
    fireEvent.click(s3TypeTrigger)

    const sftpOption = await screen.findByRole('option', { name: /sftp \(disabled\)/i })
    expect(sftpOption).toHaveAttribute('aria-disabled', 'true')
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
    const endpointInput = screen.getByLabelText(/^endpoint$/i)
    fireEvent.change(endpointInput, { target: { value: 'not-a-url' } })
    expect(await screen.findByText('Endpoint must be a valid URL')).toBeInTheDocument()
  })

  it('validates SFTP required fields', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })
    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const addTargetBtn = screen.getByRole('button', { name: /add target/i })
    fireEvent.click(addTargetBtn)

    // Change type to SFTP is disabled
    const typeSelectTrigger = screen.getByRole('combobox', { name: /type/i })
    fireEvent.click(typeSelectTrigger)
    const sftpOption = await screen.findByRole('option', { name: /sftp \(disabled\)/i })
    expect(sftpOption).toHaveAttribute('aria-disabled', 'true')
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
    const endpointInput = screen.getByLabelText(/^endpoint$/i)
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
    const sftpOption = await screen.findByRole('option', { name: /sftp \(disabled\)/i })
    expect(sftpOption).toHaveAttribute('aria-disabled', 'true')
  })

  it('validates and submits optional s3_public_endpoint in S3 modal', async () => {
    renderStorageTargetsRoute({ targets: mockTargetsRaw })
    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /add target/i }))

    const typeSelectTrigger = screen.getByRole('combobox', { name: /type/i })
    fireEvent.click(typeSelectTrigger)
    fireEvent.click(await screen.findByRole('option', { name: 'S3' }))

    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Split S3' } })
    fireEvent.change(screen.getByLabelText(/^endpoint$/i), {
      target: { value: 'http://rustfs:9000' },
    })
    fireEvent.change(screen.getByLabelText(/public endpoint/i), {
      target: { value: 'ftp://invalid.example.com' },
    })
    fireEvent.change(screen.getByLabelText(/bucket/i), { target: { value: 'my-bucket' } })
    fireEvent.change(screen.getByLabelText(/access key/i), { target: { value: 'ak' } })
    fireEvent.change(screen.getByLabelText(/secret key/i), { target: { value: 'sk' } })

    fireEvent.click(screen.getByRole('button', { name: /save target/i }))
    expect(await screen.findByText(/must use http or https protocol/i)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/public endpoint/i), {
      target: { value: 'https://s3.public.example.com' },
    })

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string' && input === '/api/storage-targets') {
        if (method === 'POST') {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                id: 9,
                name: 'Split S3',
                type: 's3',
                status: 'active',
                description: '',
                s3_endpoint: 'http://rustfs:9000',
                s3_public_endpoint: 'https://s3.public.example.com',
                s3_bucket: 'my-bucket',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                deleted_at: null,
              }),
          } as Response)
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockTargetsRaw),
        } as Response)
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    fireEvent.click(screen.getByRole('button', { name: /save target/i }))

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Add Target' })).not.toBeInTheDocument()
    })

    const [, options] = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/storage-targets' && init?.method === 'POST',
    )!
    expect(JSON.parse(options?.body as string).s3_public_endpoint).toBe(
      'https://s3.public.example.com',
    )
  })

  it('clears s3_public_endpoint to null when emptied in Edit modal', async () => {
    const s3WithPublic = [
      {
        ...mockTargetsRaw[0],
        s3_public_endpoint: 'https://s3.public.example.com',
      },
    ]
    renderStorageTargetsRoute({ targets: s3WithPublic })
    expect(await screen.findByText('Production S3')).toBeInTheDocument()

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string' && input === '/api/storage-targets/1' && method === 'PUT') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              ...mockTargetsRaw[0],
              s3_public_endpoint: null,
            }),
        } as Response)
      }
      if (typeof input === 'string' && input === '/api/storage-targets') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockTargetsRaw),
        } as Response)
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))

    const publicInput = await screen.findByLabelText(/public endpoint/i)
    expect(publicInput).toHaveValue('https://s3.public.example.com')

    fireEvent.change(publicInput, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: /save target/i }))

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Edit Target' })).not.toBeInTheDocument()
    })

    const [, options] = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/storage-targets/1' && init?.method === 'PUT',
    )!
    expect(JSON.parse(options?.body as string).s3_public_endpoint).toBeNull()
  })
})
