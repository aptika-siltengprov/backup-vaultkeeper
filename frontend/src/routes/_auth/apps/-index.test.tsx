import type { App, AppResponse } from '@/types'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route as appsRouteConfig } from '.'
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

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    getSession: () => mockGetSession(),
    signOut: () => Promise.resolve(),
  },
  useSession: () => ({ data: null, isPending: false }),
}))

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
}))

function renderAppsRoute({
  apps = mockAppsRaw,
  delay = 0,
  shouldFail = false,
}: { apps?: AppResponse[]; delay?: number; shouldFail?: boolean } = {}) {
  // Mock fetch for /api/apps
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string' && input === '/api/apps') {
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

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login Page</div>,
  })

  const routeTree = rootRoute.addChildren([authRoute.addChildren([appsTestRoute]), loginRoute])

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
    renderAppsRoute({ shouldFail: true })

    expect(await screen.findByText('Failed to load apps. Please try again.')).toBeInTheDocument()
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

  it('searches apps by name and description', async () => {
    renderAppsRoute({ apps: mockAppsRaw })

    expect(await screen.findByText('App One')).toBeInTheDocument()
    expect(screen.getByText('App Two')).toBeInTheDocument()

    const searchInput = screen.getByPlaceholderText(/search by name, description/i)

    // Filter by name
    fireEvent.change(searchInput, { target: { value: 'One' } })
    expect(screen.getByText('App One')).toBeInTheDocument()
    expect(screen.queryByText('App Two')).not.toBeInTheDocument()

    // Filter by description
    fireEvent.change(searchInput, { target: { value: 'Second' } })
    expect(screen.getByText('App Two')).toBeInTheDocument()
    expect(screen.queryByText('App One')).not.toBeInTheDocument()

    // Clear search
    fireEvent.change(searchInput, { target: { value: '' } })
    expect(screen.getByText('App One')).toBeInTheDocument()
    expect(screen.getByText('App Two')).toBeInTheDocument()
  })
})
