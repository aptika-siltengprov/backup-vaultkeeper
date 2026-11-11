import type { AppResponse, StorageTargetResponse } from '@/types'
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
import { Route as dashboardRouteConfig } from './index'
import { Route as authLayoutRoute, RootLayout } from '../_auth'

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
const mockUseSession = vi.fn()

vi.mock(
  import('@/lib/auth-client'),
  () =>
    ({
      authClient: {
        getSession: () => mockGetSession(),
        signOut: () => Promise.resolve(),
      },
      useSession: () => mockUseSession(),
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
    default_storage_target_id: 101,
    default_storage_target: {
      name: 'Target A',
      status: 'active',
    },
  },
  {
    id: 2,
    name: 'App Two',
    url: 'https://apptwo.org',
    description: 'Second description',
    status: 'inactive',
    logo_path: null,
    tags: ['tag2'],
    created_at: '2026-06-16T13:00:00.000Z',
    updated_at: '2026-06-16T13:00:00.000Z',
    default_storage_target_id: null,
    default_storage_target: null,
  },
]

const mockTargetsRaw: StorageTargetResponse[] = [
  {
    id: 101,
    name: 'Target A',
    type: 'local',
    status: 'active',
    created_at: 'now',
    updated_at: 'now',
    local_path: '/tmp/a',
    deleted_at: null,
  } as unknown as StorageTargetResponse,
]

const mockStatsRaw = {
  apps_count: 2,
  storage_targets_count: 1,
  recent_jobs: [
    {
      id: 'bk_123',
      app_id: 1,
      storage_target_id: 101,
      triggered_by: 'manual',
      status: 'success',
      triggered_at: '2026-06-21T10:00:00.000Z',
      started_at: '2026-06-21T10:01:00.000Z',
      completed_at: '2026-06-21T10:05:00.000Z',
      bytes_uploaded: 1024,
      duration_seconds: 240,
      error_message: null,
      callback_url: null,
      created_at: '2026-06-21T10:00:00.000Z',
      updated_at: '2026-06-21T10:05:00.000Z',
      app_name: 'App One',
      storage_target_name: 'Target A',
    },
  ],
  jobs_by_status: {
    success: 5,
    failed: 1,
    rejected: 0,
    in_progress: 0,
  },
  active_jobs_count: 0,
}

function renderDashboardRoute({
  stats = mockStatsRaw,
  apps = mockAppsRaw,
  targets = mockTargetsRaw,
  delay = 0,
  shouldFail = false,
}: {
  stats?: typeof mockStatsRaw | null
  apps?: AppResponse[]
  targets?: StorageTargetResponse[]
  delay?: number
  shouldFail?: boolean
} = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string') {
      if (input === '/api/dashboard') {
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
                json: () => Promise.resolve(stats),
              } as Response)
            }
          }, delay)
        })
      }
      if (input === '/api/apps') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(apps),
        } as Response)
      }
      if (input === '/api/storage-targets') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(targets),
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

  mockUseSession.mockReturnValue({
    data: {
      session: { id: 'session-id' },
      user: { name: 'Test User', email: 'test@example.com' },
    },
    isPending: false,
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

  const dashboardLoader = dashboardRouteConfig.options.loader as () => Promise<unknown>
  const DashboardComponent = dashboardRouteConfig.options.component as never
  const DashboardErrorComponent = dashboardRouteConfig.options.errorComponent as never

  const dashboardTestRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/',
    loader: dashboardLoader,
    component: DashboardComponent,
    errorComponent: DashboardErrorComponent,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login Page</div>,
  })

  const routeTree = rootRoute.addChildren([authRoute.addChildren([dashboardTestRoute]), loginRoute])

  const history = createMemoryHistory({
    initialEntries: ['/'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('Dashboard Route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders loading skeleton while loading stats', async () => {
    renderDashboardRoute({ delay: 1000 })

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    const skeletons = document.querySelectorAll('.animate-pulse')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders stats, recent jobs and quick-trigger section after loading', async () => {
    renderDashboardRoute()

    // Wait for the loader data to resolve first
    expect(await screen.findByRole('heading', { name: 'Recent Backup Jobs' })).toBeInTheDocument()

    // Title
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()

    // Summary cards
    expect(screen.getAllByText('Apps').length).toBeGreaterThan(0)
    expect(screen.getAllByText('2')[0]).toBeInTheDocument() // stats.apps_count

    expect(screen.getAllByText('Storage Targets').length).toBeGreaterThan(0)
    expect(screen.getAllByText('1')[0]).toBeInTheDocument() // stats.storage_targets_count

    // jobs by status breakdown
    expect(screen.getByText('Success:')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()

    // Recent jobs table
    expect(screen.getByText('bk_123...')).toBeInTheDocument()
    expect(screen.getAllByText('App One')[0]).toBeInTheDocument()
    expect(screen.getByText('Target A')).toBeInTheDocument()
    expect(screen.getByText('Success')).toBeInTheDocument()
    expect(screen.getByText('Manual')).toBeInTheDocument()

    // Quick Trigger section
    expect(screen.getByRole('heading', { name: 'Quick Trigger' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'App One' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trigger' })).toBeInTheDocument()
  })

  it('renders empty state when no apps exist at all', async () => {
    renderDashboardRoute({
      stats: {
        apps_count: 0,
        storage_targets_count: 0,
        recent_jobs: [],
        jobs_by_status: { success: 0, failed: 0, rejected: 0, in_progress: 0 },
        active_jobs_count: 0,
      },
      apps: [],
      targets: [],
    })

    expect(await screen.findByText('No Apps Configured')).toBeInTheDocument()
    expect(screen.getByText('Create App')).toBeInTheDocument()
  })

  it('renders error component on fetch failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderDashboardRoute({ shouldFail: true })

    expect(
      await screen.findByText('Failed to load dashboard. Please try again.'),
    ).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('renders trigger backup dialog when clicking quick-trigger', async () => {
    renderDashboardRoute()

    // Wait for the loader data to resolve first
    expect(await screen.findByRole('heading', { name: 'Recent Backup Jobs' })).toBeInTheDocument()

    // Find and click trigger button
    const triggerBtn = screen.getByRole('button', { name: 'Trigger' })
    fireEvent.click(triggerBtn)

    // Verify dialog appears
    expect(await screen.findByRole('heading', { name: 'Trigger Backup' })).toBeInTheDocument()
    expect(screen.getAllByText('App One')[0]).toBeInTheDocument()
  })
})
