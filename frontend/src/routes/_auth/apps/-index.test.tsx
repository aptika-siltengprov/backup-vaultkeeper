import type { App, AppKeyMetadata, AppResponse } from '@/types'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route as appsRouteConfig } from '.'
import { Route as appDetailRouteConfig } from './$appId'
import { Route as authLayoutRoute, RootLayout } from '../../_auth'

// Mock PointerEvent for Radix UI components in jsdom environment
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

// Mock scrollIntoView for Radix Select in jsdom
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

const mockAppsRaw: AppResponse[] = [
  {
    id: 1,
    name: 'App One',
    url: 'http://appone.com',
    description: 'First description',
    status: 'active',
    logo_path: null,
    tags: ['tag1'],
    created_at: '2026-06-16T12:00:00.000Z',
    updated_at: '2026-06-16T12:00:00.000Z',
    backup_schedule: null,
    verification_schedule: null,
  },
  {
    id: 2,
    name: 'App Two',
    url: 'https://apptwo.org',
    description: 'Second description',
    status: 'inactive',
    logo_path: 'uploads/logos/apptwo.png',
    tags: ['tag2'],
    created_at: '2026-06-16T13:00:00.000Z',
    updated_at: '2026-06-16T13:00:00.000Z',
    backup_schedule: null,
  },
]

const manyMockAppsRaw: AppResponse[] = Array.from({ length: 20 }, (_, i) => ({
  id: i + 1,
  name: `App ${i + 1}`,
  url: `http://app${i + 1}.com`,
  description: `Description ${i + 1}`,
  status: i % 2 === 0 ? 'active' : 'inactive',
  logo_path: null,
  tags: [],
  created_at: new Date(2026, 0, i + 1).toISOString(),
  updated_at: new Date(2026, 0, i + 1).toISOString(),
  backup_schedule: null,
  verification_schedule: null,
}))

function renderAppsRoute({
  apps = mockAppsRaw,
  delay = 0,
  shouldFail = false,
}: { apps?: AppResponse[]; delay?: number; shouldFail?: boolean } = {}) {
  // Mock fetch for /api/apps
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string') {
      if (input === '/api/apps') {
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
                json: () => Promise.resolve(apps),
              } as Response)
            }
          }, delay)
        })
      }
      if (input === '/api/apps/tags') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(['tag1', 'tag2']),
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
              {
                id: 102,
                name: 'Target B',
                type: 'local',
                status: 'inactive',
                created_at: 'now',
                updated_at: 'now',
                local_path: '/tmp/b',
              },
            ]),
        } as Response)
      }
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

  const appsLoader = appsRouteConfig.options.loader as () => Promise<{
    appsPromise: Promise<App[]>
  }>

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const AppsComponent = appsRouteConfig.options.component as any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const AppsErrorComponent = appsRouteConfig.options.errorComponent as any

  const appsTestRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/apps',
    loader: appsLoader,
    component: AppsComponent,
    errorComponent: AppsErrorComponent,
  })

  const appDetailLoader = appDetailRouteConfig.options.loader as () => Promise<{
    appPromise: Promise<App>
    keysPromise: Promise<AppKeyMetadata[]>
  }>

  const AppDetailComponent = appDetailRouteConfig.options.component as never
  const AppDetailErrorComponent = appDetailRouteConfig.options.errorComponent as never

  const appDetailTestRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/apps/$appId',
    loader: appDetailLoader,
    component: AppDetailComponent,
    errorComponent: AppDetailErrorComponent,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login Page</div>,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([appsTestRoute, appDetailTestRoute]),
    loginRoute,
  ])

  const history = createMemoryHistory({
    initialEntries: ['/apps'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('Apps Route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders loading state while fetching apps', async () => {
    renderAppsRoute({ delay: 1000 })

    const heading = await screen.findByRole('heading', { name: 'Apps' })
    expect(heading).toBeInTheDocument()

    const skeletons = document.querySelectorAll('[data-slot="skeleton"]')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders table with app data after loading', async () => {
    renderAppsRoute({ apps: mockAppsRaw })

    // Wait for the app data to render
    expect(await screen.findByText('App One')).toBeInTheDocument()
    expect(screen.getByText('http://appone.com')).toBeInTheDocument()
    expect(screen.getByText('First description')).toBeInTheDocument()
    expect(screen.getByText('active')).toBeInTheDocument()

    expect(screen.getByText('App Two')).toBeInTheDocument()
    expect(screen.getByText('https://apptwo.org')).toBeInTheDocument()
    expect(screen.getByText('Second description')).toBeInTheDocument()
    expect(screen.getByText('inactive')).toBeInTheDocument()

    // Assert headers
    expect(screen.getByText('Logo')).toBeInTheDocument()
    expect(screen.getByText('Name')).toBeInTheDocument()
    expect(screen.getByText('URL')).toBeInTheDocument()
    expect(screen.getByText('Status')).toBeInTheDocument()
    expect(screen.getByText('Description')).toBeInTheDocument()
    expect(screen.getByText('Tags')).toBeInTheDocument()

    // Assert tag badges
    expect(screen.getByText('tag1')).toBeInTheDocument()
    expect(screen.getByText('tag2')).toBeInTheDocument()

    // Custom logo path image check
    const logo2 = screen.getByAltText('App Two') as HTMLImageElement
    expect(logo2.src).toContain('/uploads/logos/apptwo.png')

    // Identicon fallback check
    const logo1 = screen.getByAltText('App One') as HTMLImageElement
    expect(logo1.src).toContain('https://api.dicebear.com/10.x/identicon/svg')
    expect(logo1.src).toContain('seed=App%20One')
  })

  it('renders empty state when no apps exist', async () => {
    renderAppsRoute({ apps: [] })

    expect(await screen.findByText('No apps found')).toBeInTheDocument()
  })

  it('renders error state when fetch fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderAppsRoute({ shouldFail: true })

    expect(await screen.findByText('Failed to load apps. Please try again.')).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('renders pagination controls and works', async () => {
    renderAppsRoute({ apps: manyMockAppsRaw })

    expect(await screen.findByText('App 1')).toBeInTheDocument()

    expect(screen.getByText('Rows per page')).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()

    const nextButton = screen.getByRole('button', { name: /next page/i })
    expect(nextButton).not.toBeDisabled()

    const prevButton = screen.getByRole('button', { name: /previous page/i })
    expect(prevButton).toBeDisabled()

    fireEvent.click(nextButton)
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument()
    expect(screen.getByText('App 16')).toBeInTheDocument()
  })

  it('searches apps by name, description, and tags', async () => {
    renderAppsRoute({ apps: mockAppsRaw })

    expect(await screen.findByText('App One')).toBeInTheDocument()
    expect(screen.getByText('App Two')).toBeInTheDocument()

    const searchInput = screen.getByPlaceholderText(/search by name, description, tags/i)

    // Filter by name
    fireEvent.change(searchInput, { target: { value: 'One' } })
    expect(screen.getByText('App One')).toBeInTheDocument()
    expect(screen.queryByText('App Two')).not.toBeInTheDocument()

    // Filter by description
    fireEvent.change(searchInput, { target: { value: 'Second' } })
    expect(screen.getByText('App Two')).toBeInTheDocument()
    expect(screen.queryByText('App One')).not.toBeInTheDocument()

    // Filter by tag
    fireEvent.change(searchInput, { target: { value: 'tag1' } })
    expect(screen.getByText('App One')).toBeInTheDocument()
    expect(screen.queryByText('App Two')).not.toBeInTheDocument()

    // Clear search
    fireEvent.change(searchInput, { target: { value: '' } })
    expect(screen.getByText('App One')).toBeInTheDocument()
    expect(screen.getByText('App Two')).toBeInTheDocument()
  })

  it('opens modal in create mode and validates fields', async () => {
    renderAppsRoute({ apps: mockAppsRaw })

    // Wait for the page to load
    expect(await screen.findByText('App One')).toBeInTheDocument()

    // Click "New App" button
    const newAppBtn = screen.getByRole('button', { name: /new app/i })
    fireEvent.click(newAppBtn)

    // Verify modal is open in create mode
    expect(screen.getByText('Add App')).toBeInTheDocument()

    // Trigger validation by clicking save
    const saveBtn = screen.getByRole('button', { name: /save app/i })
    fireEvent.click(saveBtn)

    // Check validation errors
    expect(await screen.findByText('Name is required')).toBeInTheDocument()
    expect(screen.getByText('URL is required')).toBeInTheDocument()

    // Enter invalid URL
    const urlInput = screen.getByLabelText(/url/i)
    fireEvent.change(urlInput, { target: { value: 'invalid-url' } })
    fireEvent.click(saveBtn)

    expect(await screen.findByText('Invalid URL format')).toBeInTheDocument()

    // Cancel modal
    const cancelBtn = screen.getByRole('button', { name: /cancel/i })
    fireEvent.click(cancelBtn)

    // Wait for modal to close
    await waitFor(() => {
      expect(screen.queryByText('Add App')).not.toBeInTheDocument()
    })
  })

  it('submits create app form successfully', async () => {
    renderAppsRoute({ apps: mockAppsRaw })

    // Wait for the page to load
    expect(await screen.findByText('App One')).toBeInTheDocument()

    // Click "New App" button
    const newAppBtn = screen.getByRole('button', { name: /new app/i })
    fireEvent.click(newAppBtn)

    // Fill form
    const nameInput = screen.getByLabelText(/name/i)
    const urlInput = screen.getByLabelText(/url/i)
    const descInput = screen.getByLabelText(/description/i)

    fireEvent.change(nameInput, { target: { value: 'App Three' } })
    fireEvent.change(urlInput, { target: { value: 'https://appthree.com' } })
    fireEvent.change(descInput, { target: { value: 'Third description' } })

    // Mock successful creation response
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string') {
        if (input === '/api/apps') {
          if (method === 'POST') {
            return Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve({
                  id: 3,
                  name: 'App Three',
                  url: 'https://appthree.com',
                  description: 'Third description',
                  status: 'active',
                  logo_path: null,
                  tags: [],
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                  backup_schedule: null,
                }),
            } as Response)
          }
          if (method === 'GET') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve(mockAppsRaw),
            } as Response)
          }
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

    // Click save
    const saveBtn = screen.getByRole('button', { name: /save app/i })
    fireEvent.click(saveBtn)

    // Wait for modal to close
    await waitFor(() => {
      expect(screen.queryByText('Add App')).not.toBeInTheDocument()
    })

    // Assert fetch was called with correct arguments
    const [, options] = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/apps' && init?.method === 'POST',
    )!

    expect(options?.method).toBe('POST')
    expect(options?.body).toBeInstanceOf(FormData)
    expect(options?.headers).toBeUndefined()

    const formData = options?.body as FormData
    expect(formData.get('name')).toBe('App Three')
    expect(formData.get('url')).toBe('https://appthree.com')
    expect(formData.get('description')).toBe('Third description')
    expect(formData.get('status')).toBe('active')
    expect(formData.get('tags')).toBe('[]')
  })

  it('pre-fills and submits edit app form successfully', async () => {
    renderAppsRoute({ apps: mockAppsRaw })

    // Wait for the page to load
    expect(await screen.findByText('App One')).toBeInTheDocument()

    // Click row actions button
    const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(actionButtons[0], { button: 0 })

    // Click Edit item
    const editBtn = await screen.findByText('Edit')
    fireEvent.click(editBtn)

    // Verify modal is open in edit mode with pre-filled details
    expect(screen.getByText('Edit App')).toBeInTheDocument()

    const nameInput = screen.getByLabelText(/name/i) as HTMLInputElement
    const urlInput = screen.getByLabelText(/url/i) as HTMLInputElement
    const descInput = screen.getByLabelText(/description/i) as HTMLTextAreaElement

    expect(nameInput.value).toBe('App One')
    expect(urlInput.value).toBe('http://appone.com')
    expect(descInput.value).toBe('First description')

    // Change Name
    fireEvent.change(nameInput, { target: { value: 'App One Edited' } })

    // Mock successful edit response
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string') {
        if (input === '/api/apps/1') {
          if (method === 'PUT') {
            return Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve({
                  id: 1,
                  name: 'App One Edited',
                  url: 'http://appone.com',
                  description: 'First description',
                  status: 'active',
                  logo_path: null,
                  tags: ['tag1'],
                  created_at: mockAppsRaw[0].created_at,
                  updated_at: new Date().toISOString(),
                  backup_schedule: null,
                }),
            } as Response)
          }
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
        if (input === '/api/apps/tags') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(['tag1', 'tag2']),
          } as Response)
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    // Click save
    const saveBtn = screen.getByRole('button', { name: /save app/i })
    fireEvent.click(saveBtn)

    // Wait for modal to close
    await waitFor(() => {
      expect(screen.queryByText('Edit App')).not.toBeInTheDocument()
    })

    // Assert fetch was called with correct arguments
    const [, options] = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/apps/1' && init?.method === 'PUT',
    )!

    expect(options?.method).toBe('PUT')
    expect(options?.body).toBeInstanceOf(FormData)
    expect(options?.headers).toBeUndefined()

    const formData = options?.body as FormData
    expect(formData.get('name')).toBe('App One Edited')
    expect(formData.get('url')).toBe('http://appone.com')
    expect(formData.get('description')).toBe('First description')
    expect(formData.get('status')).toBe('active')
    expect(formData.get('tags')).toBe('["tag1"]')
  })

  describe('delete confirmation', () => {
    it('opens delete confirmation dialog when clicking Delete in row actions', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      // Click row actions button
      const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
      fireEvent.pointerDown(actionButtons[0], { button: 0 })

      // Click Delete item
      const menuDeleteBtn = await screen.findByText('Delete')
      fireEvent.click(menuDeleteBtn)

      // Verify dialog is open with correct content
      expect(screen.getByText('Delete App')).toBeInTheDocument()
      expect(
        screen.getByText('Are you sure you want to delete App One? This cannot be undone.'),
      ).toBeInTheDocument()
    })

    it('sends DELETE request on confirm and closes dialog', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      // Open dropdown and click Delete
      const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
      fireEvent.pointerDown(actionButtons[0], { button: 0 })

      const menuDeleteBtn = await screen.findByText('Delete')
      fireEvent.click(menuDeleteBtn)

      // Verify dialog opened
      expect(screen.getByText('Delete App')).toBeInTheDocument()

      // Mock DELETE and subsequent GET (from router.invalidate)
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
        const method = init?.method || 'GET'
        if (typeof input === 'string') {
          if (input === '/api/apps/1' && method === 'DELETE') {
            return Promise.resolve({ ok: true, json: () => Promise.resolve({}) } as Response)
          }
          if (input === '/api/apps' && method === 'GET') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve(mockAppsRaw),
            } as Response)
          }
        }
        return Promise.reject(new Error(`Unexpected fetch: ${input}`))
      })

      // Click Delete in confirmation dialog
      const confirmBtn = screen.getByRole('button', { name: /^delete$/i })
      fireEvent.click(confirmBtn)

      // Wait for dialog to close
      await waitFor(() => {
        expect(screen.queryByText('Delete App')).not.toBeInTheDocument()
      })

      // Assert DELETE was called with correct URL
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/apps/1',
        expect.objectContaining({ method: 'DELETE' }),
      )
    })

    it('closes dialog when cancelling', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      // Open dropdown and click Delete
      const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
      fireEvent.pointerDown(actionButtons[0], { button: 0 })

      const menuDeleteBtn = await screen.findByText('Delete')
      fireEvent.click(menuDeleteBtn)

      // Verify dialog opened
      expect(screen.getByText('Delete App')).toBeInTheDocument()

      // Click Cancel
      const cancelBtn = screen.getByRole('button', { name: /cancel/i })
      fireEvent.click(cancelBtn)

      // Wait for dialog to close
      await waitFor(() => {
        expect(screen.queryByText('Delete App')).not.toBeInTheDocument()
      })
    })
  })

  describe('Manage Keys row action', () => {
    it('dropdown contains Manage Keys alongside Edit and Delete', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
      fireEvent.pointerDown(actionButtons[0], { button: 0 })

      expect(await screen.findByText('Manage Keys')).toBeInTheDocument()
      expect(screen.getByText('Edit')).toBeInTheDocument()
      expect(screen.getByText('Delete')).toBeInTheDocument()
    })

    it('clicking Manage Keys navigates to the app detail page', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
        const url = typeof input === 'string' ? input : ''
        if (url === '/api/apps') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockAppsRaw),
          } as Response)
        }
        if (url === '/api/apps/1') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockAppsRaw[0]),
          } as Response)
        }
        if (url === '/api/apps/1/keys') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve([]),
          } as Response)
        }
        if (url.startsWith('/api/backup-jobs')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve([]),
          } as Response)
        }
        if (url === '/api/storage-targets') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve([]),
          } as Response)
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`))
      })

      const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
      fireEvent.pointerDown(actionButtons[0], { button: 0 })

      const manageKeysBtn = await screen.findByText('Manage Keys')
      fireEvent.click(manageKeysBtn)

      expect(await screen.findByText('Create Key')).toBeInTheDocument()
    })

    it('Manage Keys is available for active and inactive apps', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const actionButtons = screen.getAllByRole('button', { name: /open menu/i })

      fireEvent.pointerDown(actionButtons[0], { button: 0 })
      expect(await screen.findByText('Manage Keys')).toBeInTheDocument()
      fireEvent.click(document.body)

      fireEvent.pointerDown(actionButtons[1], { button: 0 })
      expect(await screen.findByText('Manage Keys')).toBeInTheDocument()
    })
  })

  it('displays server-side validation errors', async () => {
    renderAppsRoute({ apps: mockAppsRaw })

    // Wait for page load
    expect(await screen.findByText('App One')).toBeInTheDocument()

    // Click "New App" button
    const newAppBtn = screen.getByRole('button', { name: /new app/i })
    fireEvent.click(newAppBtn)

    // Fill form
    const nameInput = screen.getByLabelText(/name/i)
    const urlInput = screen.getByLabelText(/url/i)

    fireEvent.change(nameInput, { target: { value: 'Duplicate App' } })
    fireEvent.change(urlInput, { target: { value: 'https://duplicate.com' } })

    // Mock 400 response from server
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const method = init?.method || 'GET'
      if (typeof input === 'string') {
        if (input === '/api/apps' && method === 'POST') {
          return Promise.resolve({
            ok: false,
            status: 400,
            json: () => Promise.resolve({ status: 'error', message: 'App name must be unique' }),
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

    // Click save
    const saveBtn = screen.getByRole('button', { name: /save app/i })
    fireEvent.click(saveBtn)

    // Check error display
    expect(await screen.findByText('App name must be unique')).toBeInTheDocument()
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

      const nameInput = screen.getByLabelText(/name/i)
      const urlInput = screen.getByLabelText(/url/i)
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

      const actionButtons = screen.getAllByRole('button', { name: /open menu/i })
      fireEvent.pointerDown(actionButtons[1], { button: 0 })

      const editBtn = await screen.findByText('Edit')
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

      const nameInput = screen.getByLabelText(/name/i)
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

      const nameInput = screen.getByLabelText(/name/i)
      const urlInput = screen.getByLabelText(/url/i)
      fireEvent.change(nameInput, { target: { value: 'Targeted App' } })
      fireEvent.change(urlInput, { target: { value: 'https://targeted.com' } })

      // Open select dropdown
      const targetTrigger = screen.getByRole('combobox', { name: /Default Storage Target/i })
      fireEvent.click(targetTrigger)

      // Active Target A should be visible
      const targetOption = await screen.findByRole('option', { name: 'Target A' })
      expect(targetOption).toBeInTheDocument()

      // Inactive Target B should NOT be visible
      expect(screen.queryByRole('option', { name: 'Target B' })).not.toBeInTheDocument()

      // Select Target A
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

  describe('Backup Schedule Field', () => {
    it('shows Backup Schedule (Cron) field in create modal', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      expect(screen.getByText('Add App')).toBeInTheDocument()
      expect(screen.getByLabelText(/backup schedule/i)).toBeInTheDocument()
    })

    it('renders preset buttons for common cron schedules', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const hourlyBtns = screen.getAllByText('Hourly')
      expect(hourlyBtns.length).toBe(2)
      expect(screen.getAllByText('Daily at 2 AM').length).toBe(2)
      expect(screen.getAllByText('Weekly on Sunday').length).toBe(2)
    })

    it('clicking Hourly preset fills the input with "0 * * * *"', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const hourlyBtns = screen.getAllByText('Hourly')
      fireEvent.click(hourlyBtns[0])

      const input = screen.getByLabelText(/backup schedule/i) as HTMLInputElement
      expect(input.value).toBe('0 * * * *')
    })

    it('submits backupSchedule value in FormData', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const nameInput = screen.getByLabelText(/name/i)
      const urlInput = screen.getByLabelText(/url/i)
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
  })

  describe('Verification Schedule Field', () => {
    it('shows Verification Schedule (Cron) field in create modal', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      expect(screen.getByText('Add App')).toBeInTheDocument()
      expect(screen.getByLabelText(/verification schedule/i)).toBeInTheDocument()
    })

    it('renders preset buttons for common cron schedules', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const hourlyBtns = screen.getAllByText('Hourly')
      expect(hourlyBtns.length).toBe(2)
      expect(screen.getAllByText('Daily at 2 AM').length).toBe(2)
      expect(screen.getAllByText('Weekly on Sunday').length).toBe(2)
    })

    it('clicking Hourly preset fills the input with "0 * * * *"', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const hourlyBtns = screen.getAllByText('Hourly')
      // Second Hourly button belongs to verification schedule
      fireEvent.click(hourlyBtns[1])

      const input = screen.getByLabelText(/verification schedule/i) as HTMLInputElement
      expect(input.value).toBe('0 * * * *')
    })

    it('submits verificationSchedule value in FormData', async () => {
      renderAppsRoute({ apps: mockAppsRaw })

      expect(await screen.findByText('App One')).toBeInTheDocument()

      const newAppBtn = screen.getByRole('button', { name: /new app/i })
      fireEvent.click(newAppBtn)

      const nameInput = screen.getByLabelText(/name/i)
      const urlInput = screen.getByLabelText(/url/i)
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
