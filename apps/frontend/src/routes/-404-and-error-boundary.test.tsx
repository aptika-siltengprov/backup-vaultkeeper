import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
  createRootRoute,
  createRoute,
  Outlet,
} from '@tanstack/react-router'
import { NotFoundPage } from '@/components/shared/not-found'
import { GlobalErrorComponent } from '@/components/shared/global-error'
import { RootLayout, Route as authLayoutRoute } from './_auth'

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

const mockGetSession = vi.fn()
const mockSignOut = vi.fn()
const mockUseSession = vi.fn()

vi.mock(
  import('@/lib/auth-client'),
  () =>
    ({
      authClient: {
        getSession: () => mockGetSession(),
        signOut: (...args: unknown[]) => mockSignOut(...args),
      },
      useSession: () => mockUseSession(),
    }) as unknown as Partial<typeof import('@/lib/auth-client')>,
)

function createTestRouter(initialRoute = '/') {
  const rootRoute = createRootRoute({
    component: Outlet,
    notFoundComponent: NotFoundPage,
    errorComponent: GlobalErrorComponent,
  })

  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    pendingComponent: authLayoutRoute.options.pendingComponent,
    component: RootLayout,
  })

  const indexRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/',
    component: () => <div>Protected Dashboard</div>,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login Page</div>,
  })

  const errorLoaderRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/error-loader',
    loader: () => {
      throw new Error('Loader Failed Error')
    },
    component: () => <div>Should not render</div>,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([indexRoute]),
    loginRoute,
    errorLoaderRoute,
  ])

  const history = createMemoryHistory({
    initialEntries: [initialRoute],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return router
}

describe('404 Page and Global Error Boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    // Default mock: authenticated
    mockUseSession.mockReturnValue({
      data: {
        session: { id: 'session-id' },
        user: { name: 'shadcn', email: 'm@example.com' },
      },
      isPending: false,
    })
    mockGetSession.mockResolvedValue({
      data: {
        session: { id: 'session-id' },
        user: { name: 'shadcn', email: 'm@example.com' },
      },
    })
    // Reset DEV mode to true
    import.meta.env.DEV = true
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders 404 page with sidebar when navigating to /nonexistent as authenticated user', async () => {
    const router = createTestRouter('/nonexistent')
    render(<RouterProvider router={router} />)

    // Wait for the not found page to render
    expect(await screen.findByText('Page not found')).toBeInTheDocument()
    expect(screen.getByText(/The page you're looking for doesn't exist/i)).toBeInTheDocument()

    // Check that sidebar elements are visible (e.g. user info "shadcn")
    expect(screen.getByText('shadcn')).toBeInTheDocument()

    // Check link back to dashboard
    const homeBtn = screen.getByRole('link', { name: /go to dashboard/i })
    expect(homeBtn).toBeInTheDocument()
    expect(homeBtn).toHaveAttribute('href', '/')
  })

  it('redirects to /login when navigating to /nonexistent as unauthenticated user', async () => {
    mockUseSession.mockReturnValue({ data: null, isPending: false })
    mockGetSession.mockResolvedValue({ data: null })

    const router = createTestRouter('/nonexistent')
    render(<RouterProvider router={router} />)

    // Should redirect to login page
    expect(await screen.findByText('Login Page')).toBeInTheDocument()
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
  })

  it('renders 404 page without sidebar when visiting unprotected non-existent path as unauthenticated user', async () => {
    mockUseSession.mockReturnValue({ data: null, isPending: false })
    mockGetSession.mockResolvedValue({ data: null })

    const router = createTestRouter('/login/nonexistent')
    render(<RouterProvider router={router} />)

    // Should render 404 page
    expect(await screen.findByText('Page not found')).toBeInTheDocument()
    // Should NOT show sidebar (no "shadcn" name)
    expect(screen.queryByText('shadcn')).not.toBeInTheDocument()
  })

  it('renders global error component and shows details in dev mode when route loader throws', async () => {
    import.meta.env.DEV = true
    const router = createTestRouter('/error-loader')
    render(<RouterProvider router={router} />)

    expect(await screen.findByText('Something went wrong')).toBeInTheDocument()
    expect(screen.getByText('Loader Failed Error')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /go to dashboard/i })).toBeInTheDocument()
  })

  it('renders global error component with generic message in production mode when route loader throws', async () => {
    import.meta.env.DEV = false
    const router = createTestRouter('/error-loader')
    render(<RouterProvider router={router} />)

    expect(await screen.findByText('Something went wrong')).toBeInTheDocument()
    expect(
      screen.getByText('An unexpected error occurred while loading this page.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Loader Failed Error')).not.toBeInTheDocument()
  })

  it('triggers router recovery actions when clicking Try Again', async () => {
    const router = createTestRouter('/error-loader')
    const invalidateSpy = vi.spyOn(router, 'invalidate')
    render(<RouterProvider router={router} />)

    const tryAgainBtn = await screen.findByRole('button', { name: /try again/i })
    fireEvent.click(tryAgainBtn)

    expect(invalidateSpy).toHaveBeenCalled()
  })
})
