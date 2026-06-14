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

const mockSignOut = vi.fn()
const mockUseSession = vi.fn()

vi.mock('@/lib/auth-client', () => ({
  useSession: () => mockUseSession(),
  authClient: {
    signOut: (...args: unknown[]) => mockSignOut(...args),
  },
}))

import { RootLayout } from './root-layout'

function renderRootLayout(initialRoute = '/') {
  const rootRoute = createRootRoute({
    component: Outlet,
  })

  const rootLayoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'root-layout',
    component: RootLayout,
  })

  const indexRoute = createRoute({
    getParentRoute: () => rootLayoutRoute,
    path: '/',
    component: () => <div>Home</div>,
  })

  const aboutRoute = createRoute({
    getParentRoute: () => rootLayoutRoute,
    path: '/about',
    component: () => <div>About</div>,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login page</div>,
  })

  const routeTree = rootRoute.addChildren([
    rootLayoutRoute.addChildren([indexRoute, aboutRoute]),
    loginRoute,
  ])

  const history = createMemoryHistory({
    initialEntries: [initialRoute],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('RootLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseSession.mockReturnValue({
      data: { user: { email: 'owner@mail.local' } },
      isPending: false,
    })
  })

  it('renders sign-out button when authenticated', async () => {
    renderRootLayout('/')
    expect(await screen.findByText('Sign Out')).toBeInTheDocument()
  })

  it('does not render sign-out button when not authenticated', async () => {
    mockUseSession.mockReturnValue({ data: null, isPending: false })
    renderRootLayout('/')
    expect(await screen.findByText('About')).toBeInTheDocument()
    expect(screen.queryByText('Sign Out')).not.toBeInTheDocument()
  })

  it('calls signOut on sign-out button click and navigates to /login', async () => {
    mockSignOut.mockImplementation(({ fetchOptions }) => {
      fetchOptions.onSuccess()
      return Promise.resolve()
    })
    renderRootLayout('/')
    const signOutBtn = await screen.findByText('Sign Out')
    fireEvent.click(signOutBtn)
    await vi.waitFor(() => {
      expect(mockSignOut).toHaveBeenCalled()
    })
    expect(await screen.findByText('Login page')).toBeInTheDocument()
  })
})
