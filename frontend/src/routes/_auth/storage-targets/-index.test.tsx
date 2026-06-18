import type { StorageTargetResponse } from '@/types'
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

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    getSession: () => mockGetSession(),
    signOut: () => Promise.resolve(),
  },
  useSession: () => ({ data: null, isPending: false }),
}))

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
    s3_endpoint: 's3.us-east-1.amazonaws.com',
    s3_region: 'us-east-1',
    s3_bucket: 'prod-backups',
    s3_path: '/db',
    local_path: null,
    sftp_host: null,
    sftp_port: null,
    sftp_username: null,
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

  const loaderFn = storageTargetsRouteConfig.options.loader as () => Promise<any>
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
    renderStorageTargetsRoute({ shouldFail: true })

    expect(await screen.findByText(/Failed to load Storage Targets/i)).toBeInTheDocument()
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
})
