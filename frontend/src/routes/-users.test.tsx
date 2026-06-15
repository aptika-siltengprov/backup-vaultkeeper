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
import { Route as authLayoutRoute, RootLayout } from './_auth'
import { Route as usersRouteConfig } from './_auth/users'
import type { UserResponse } from '@/components/users/columns'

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

const mockUsers = [
  {
    id: '1',
    name: 'John Doe',
    email: 'john@example.com',
    username: 'johndoe',
    image: null,
    emailVerified: true,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  },
  {
    id: '2',
    name: 'Jane Smith',
    email: 'jane@example.com',
    username: 'janesmith',
    image: null,
    emailVerified: true,
    createdAt: '2024-01-02T00:00:00.000Z',
    updatedAt: '2024-01-02T00:00:00.000Z',
  },
]

const manyMockUsers: UserResponse[] = Array.from({ length: 20 }, (_, i) => ({
  id: `${i + 1}`,
  name: `User ${i + 1}`,
  email: `user${i + 1}@example.com`,
  username: `user${i + 1}`,
  image: null,
  emailVerified: true,
  createdAt: new Date(2024, 0, i + 1).toISOString(),
  updatedAt: new Date(2024, 0, i + 1).toISOString(),
}))

function renderUsersRoute({
  users = mockUsers,
  delay = 0,
}: { users?: UserResponse[]; delay?: number } = {}) {
  // Mock fetch for /api/users
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string' && input === '/api/users') {
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve({
            ok: true,
            json: () => Promise.resolve(users),
          } as Response)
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

  // Extract loader and use it with type assertion
  const usersLoader = usersRouteConfig.options.loader as () => Promise<{
    usersPromise: Promise<UserResponse[]>
  }>

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const UsersComponent = usersRouteConfig.options.component as any

  const usersTestRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/users',
    loader: usersLoader,
    component: UsersComponent,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login Page</div>,
  })

  const routeTree = rootRoute.addChildren([authRoute.addChildren([usersTestRoute]), loginRoute])

  const history = createMemoryHistory({
    initialEntries: ['/users'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('Users Route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders loading state while fetching users', async () => {
    // Use a long delay to ensure we see the loading state
    renderUsersRoute({ delay: 1000 })

    // Should see the page heading immediately (use role to avoid matching sidebar nav item)
    const heading = await screen.findByRole('heading', { name: 'Manage User' })
    expect(heading).toBeInTheDocument()

    // Should see loading skeleton (multiple skeleton elements)
    const skeletons = document.querySelectorAll('[data-slot="skeleton"]')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders table with user data after loading', async () => {
    renderUsersRoute({ users: mockUsers })

    // Wait for the page to load and user data to appear
    expect(await screen.findByText('John Doe')).toBeInTheDocument()
    expect(screen.getByText('johndoe')).toBeInTheDocument()
    expect(screen.getByText('Jane Smith')).toBeInTheDocument()
    expect(screen.getByText('janesmith')).toBeInTheDocument()

    // Should have column headers
    expect(screen.getByText('Name')).toBeInTheDocument()
    expect(screen.getByText('Username')).toBeInTheDocument()
  })

  it('renders empty state when no users exist', async () => {
    renderUsersRoute({ users: [] })

    // Wait for empty state message
    expect(await screen.findByText('No users found')).toBeInTheDocument()
  })

  it('renders pagination controls', async () => {
    renderUsersRoute({ users: mockUsers })

    // Wait for table to render
    expect(await screen.findByText('John Doe')).toBeInTheDocument()

    // Should have pagination controls
    expect(screen.getByText('Rows per page')).toBeInTheDocument()
    expect(screen.getByText(/Page 1 of/)).toBeInTheDocument()
  })

  it('disables previous button on first page', async () => {
    renderUsersRoute({ users: manyMockUsers })

    expect(await screen.findByText('User 1')).toBeInTheDocument()

    const prevButton = screen.getByRole('button', { name: /previous page/i })
    expect(prevButton).toBeDisabled()
  })

  it('navigates to next page when clicking next button', async () => {
    renderUsersRoute({ users: manyMockUsers })

    expect(await screen.findByText('User 1')).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()

    const nextButton = screen.getByRole('button', { name: /next page/i })
    fireEvent.click(nextButton)

    // Should show page 2 with remaining users
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument()
    expect(screen.getByText('User 16')).toBeInTheDocument()
  })

  it('disables next button on last page', async () => {
    renderUsersRoute({ users: manyMockUsers })

    expect(await screen.findByText('User 1')).toBeInTheDocument()

    // Navigate to last page
    const nextButton = screen.getByRole('button', { name: /next page/i })
    fireEvent.click(nextButton)

    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument()
    expect(nextButton).toBeDisabled()
  })

  it('changes page size when selecting different option', async () => {
    renderUsersRoute({ users: manyMockUsers })

    expect(await screen.findByText('User 1')).toBeInTheDocument()

    // Click page size trigger (combobox role) to open select dropdown
    const pageSizeTrigger = screen.getByRole('combobox')
    fireEvent.click(pageSizeTrigger)

    // Find and click the "100" option in the portal
    const option100 = await screen.findByRole('option', { name: '100' })
    fireEvent.click(option100)

    // All 20 users should be visible on one page
    expect(screen.getByText('User 1')).toBeInTheDocument()
    expect(screen.getByText('User 20')).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument()
  })
})
