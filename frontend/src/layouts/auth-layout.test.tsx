import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
  createRootRoute,
  createRoute,
  Outlet,
} from '@tanstack/react-router'

const mockUseSession = vi.fn()

vi.mock('@/lib/auth-client', () => ({
  useSession: () => mockUseSession(),
}))

import { AuthLayout } from './auth-layout'

function renderAuthLayout(initialRoute = '/') {
  const rootRoute = createRootRoute({
    component: Outlet,
  })

  const authLayoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'auth',
    component: AuthLayout,
  })

  const indexRoute = createRoute({
    getParentRoute: () => authLayoutRoute,
    path: '/',
    component: () => <div>Protected content</div>,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login page</div>,
  })

  const routeTree = rootRoute.addChildren([authLayoutRoute.addChildren([indexRoute]), loginRoute])

  const history = createMemoryHistory({
    initialEntries: [initialRoute],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('AuthLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows loading state while session check is pending', async () => {
    mockUseSession.mockReturnValue({ data: null, isPending: true })
    renderAuthLayout('/')
    expect(await screen.findByText('Checking session...')).toBeInTheDocument()
  })

  it('renders children when authenticated', async () => {
    mockUseSession.mockReturnValue({
      data: { user: { email: 'owner@mail.local' } },
      isPending: false,
    })
    renderAuthLayout('/')
    expect(await screen.findByText('Protected content')).toBeInTheDocument()
  })

  it('redirects to /login when not authenticated', async () => {
    mockUseSession.mockReturnValue({ data: null, isPending: false })
    renderAuthLayout('/')
    expect(await screen.findByText('Login page')).toBeInTheDocument()
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
  })
})
