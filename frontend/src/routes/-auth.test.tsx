import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
  createRootRoute,
  createRoute,
  Outlet,
} from '@tanstack/react-router'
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

function renderAuthRoute(initialRoute = '/') {
  const rootRoute = createRootRoute({
    component: Outlet,
  })

  // Define the route manually using options from actual _auth.tsx Route to avoid duplicate __root__ IDs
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

  const routeTree = rootRoute.addChildren([authRoute.addChildren([indexRoute]), loginRoute])

  const history = createMemoryHistory({
    initialEntries: [initialRoute],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('Auth Route and Layout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseSession.mockReturnValue({
      data: {
        session: { id: 'session-id' },
        user: { name: 'shadcn', email: 'm@example.com' },
      },
      isPending: false,
    })
  })

  it('redirects to /login when not authenticated', async () => {
    mockGetSession.mockResolvedValue({ data: null })
    renderAuthRoute('/')
    expect(await screen.findByText('Login Page')).toBeInTheDocument()
    expect(screen.queryByText('Protected Dashboard')).not.toBeInTheDocument()
  })

  it('renders protected content and layout when authenticated', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { id: 'session-id' },
        user: { name: 'shadcn', email: 'm@example.com' },
      },
    })
    renderAuthRoute('/')
    expect(await screen.findByText('Protected Dashboard')).toBeInTheDocument()
    expect(screen.getByText('shadcn')).toBeInTheDocument()
  })

  it('calls signOut and redirects to /login on logout click', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { id: 'session-id' },
        user: { name: 'shadcn', email: 'm@example.com' },
      },
    })
    mockSignOut.mockImplementation(({ fetchOptions }) => {
      fetchOptions.onSuccess()
      return Promise.resolve()
    })

    renderAuthRoute('/')

    // Find layout elements and interact
    const trigger = await screen.findByText('shadcn')
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false })
    fireEvent.click(trigger)

    const logOutBtn = await screen.findByText('Log out')
    fireEvent.pointerDown(logOutBtn, { button: 0, ctrlKey: false })
    fireEvent.click(logOutBtn)

    await vi.waitFor(() => {
      expect(mockSignOut).toHaveBeenCalled()
    })
    expect(await screen.findByText('Login Page')).toBeInTheDocument()
  })
})
