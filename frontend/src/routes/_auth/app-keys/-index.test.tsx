import type { GlobalAppKey, GlobalAppKeyResponse } from '@/types'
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
import { Route as appKeysRouteConfig } from '.'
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

const mockKeysRaw: GlobalAppKeyResponse[] = [
  {
    id: 1,
    label: 'Production Key',
    key_prefix: 'mw_7f3a',
    last_used_at: '2026-06-15T10:00:00.000Z',
    revoked_at: null,
    created_at: '2026-06-01T08:00:00.000Z',
    app_id: 1,
    app_name: 'App One',
  },
  {
    id: 2,
    label: 'Staging Key',
    key_prefix: 'mw_8b2c',
    last_used_at: null,
    revoked_at: '2026-06-10T12:00:00.000Z',
    created_at: '2026-05-20T09:00:00.000Z',
    app_id: 2,
    app_name: 'App Two',
  },
  {
    id: 3,
    label: 'Development Key',
    key_prefix: 'mw_9c1d',
    last_used_at: '2026-06-16T14:30:00.000Z',
    revoked_at: null,
    created_at: '2026-06-10T10:00:00.000Z',
    app_id: 1,
    app_name: 'App One',
  },
]

const manyMockKeysRaw: GlobalAppKeyResponse[] = Array.from({ length: 20 }, (_, i) => ({
  id: i + 1,
  label: `Key ${i + 1}`,
  key_prefix: `mw_${(i + 1).toString(16).padStart(4, '0')}`,
  last_used_at: i % 2 === 0 ? '2026-06-15T10:00:00.000Z' : null,
  revoked_at: i % 3 === 0 ? '2026-06-10T12:00:00.000Z' : null,
  created_at: new Date(2026, 0, i + 1).toISOString(),
  app_id: (i % 3) + 1,
  app_name: `App ${(i % 3) + 1}`,
}))

function renderAppKeysRoute({
  keys = mockKeysRaw,
  delay = 0,
  shouldFail = false,
}: { keys?: GlobalAppKeyResponse[]; delay?: number; shouldFail?: boolean } = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string' && input === '/api/app-keys') {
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
              json: () => Promise.resolve(keys),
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

  const appKeysLoader = appKeysRouteConfig.options.loader as () => Promise<{
    keysPromise: Promise<GlobalAppKey[]>
  }>

  const AppKeysComponent = appKeysRouteConfig.options.component as never
  const AppKeysErrorComponent = appKeysRouteConfig.options.errorComponent as never

  const appKeysTestRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/app-keys',
    loader: appKeysLoader,
    component: AppKeysComponent,
    errorComponent: AppKeysErrorComponent,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login Page</div>,
  })

  const routeTree = rootRoute.addChildren([authRoute.addChildren([appKeysTestRoute]), loginRoute])

  const history = createMemoryHistory({
    initialEntries: ['/app-keys'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('App Keys Route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders loading state while fetching keys', async () => {
    renderAppKeysRoute({ delay: 1000 })

    const heading = await screen.findByRole('heading', { name: 'App Keys' })
    expect(heading).toBeInTheDocument()

    const skeletons = document.querySelectorAll('[data-slot="skeleton"]')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders table with keys from multiple apps after loading', async () => {
    renderAppKeysRoute({ keys: mockKeysRaw })

    expect(await screen.findByText('Production Key')).toBeInTheDocument()
    expect(screen.getByText('Staging Key')).toBeInTheDocument()
    expect(screen.getByText('Development Key')).toBeInTheDocument()

    const appOneLinks = screen.getAllByText('App One')
    expect(appOneLinks.length).toBe(2)
    expect(screen.getByText('App Two')).toBeInTheDocument()

    const activeBadges = screen.getAllByText('Active')
    expect(activeBadges.length).toBe(2)
    expect(screen.getByText('Revoked')).toBeInTheDocument()

    expect(screen.getByText('mw_7f3a...')).toBeInTheDocument()
    expect(screen.getByText('mw_8b2c...')).toBeInTheDocument()
    expect(screen.getByText('mw_9c1d...')).toBeInTheDocument()

    expect(screen.getAllByText('Revoke').length).toBeGreaterThan(0)

    expect(screen.getByText('App')).toBeInTheDocument()
    expect(screen.getByText('Label')).toBeInTheDocument()
    expect(screen.getByText('Key Prefix')).toBeInTheDocument()
    expect(screen.getByText('Status')).toBeInTheDocument()
    expect(screen.getByText('Created')).toBeInTheDocument()
  })

  it('renders "Never" for keys that have never been used', async () => {
    renderAppKeysRoute({ keys: mockKeysRaw })

    expect(await screen.findByText('Never')).toBeInTheDocument()
  })

  it('app name is clickable and navigates to app detail page', async () => {
    renderAppKeysRoute({ keys: mockKeysRaw })

    await waitFor(() => {
      expect(screen.getAllByText('App One').length).toBe(2)
    })

    const appLinks = screen.getAllByText('App One')
    expect(appLinks[0].closest('a')).toHaveAttribute('href', '/apps/1')
  })

  it('renders empty state when no keys exist', async () => {
    renderAppKeysRoute({ keys: [] })

    expect(await screen.findByText('No App Keys found')).toBeInTheDocument()
  })

  it('renders error state when fetch fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderAppKeysRoute({ shouldFail: true })

    expect(
      await screen.findByText('Failed to load App Keys. Please try again.'),
    ).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('renders pagination controls with many keys', async () => {
    renderAppKeysRoute({ keys: manyMockKeysRaw })

    expect(await screen.findByText('Key 1')).toBeInTheDocument()
    expect(screen.getByText('Rows per page')).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()

    const nextButton = screen.getByRole('button', { name: /next page/i })
    expect(nextButton).not.toBeDisabled()

    const prevButton = screen.getByRole('button', { name: /previous page/i })
    expect(prevButton).toBeDisabled()

    fireEvent.click(nextButton)
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument()
    expect(screen.getByText('Key 16')).toBeInTheDocument()
  })

  it('searches keys by app name and label', async () => {
    renderAppKeysRoute({ keys: mockKeysRaw })

    expect(await screen.findByText('Production Key')).toBeInTheDocument()
    expect(screen.getByText('Staging Key')).toBeInTheDocument()
    expect(screen.getByText('Development Key')).toBeInTheDocument()

    const searchInput = screen.getByPlaceholderText(/search/i)

    fireEvent.change(searchInput, { target: { value: 'Production' } })
    expect(screen.getByText('Production Key')).toBeInTheDocument()
    expect(screen.queryByText('Staging Key')).not.toBeInTheDocument()
    expect(screen.queryByText('Development Key')).not.toBeInTheDocument()

    fireEvent.change(searchInput, { target: { value: 'App Two' } })
    expect(screen.getByText('Staging Key')).toBeInTheDocument()
    expect(screen.queryByText('Production Key')).not.toBeInTheDocument()
    expect(screen.queryByText('Development Key')).not.toBeInTheDocument()

    fireEvent.change(searchInput, { target: { value: '' } })
    expect(screen.getByText('Production Key')).toBeInTheDocument()
    expect(screen.getByText('Staging Key')).toBeInTheDocument()
    expect(screen.getByText('Development Key')).toBeInTheDocument()
  })

  describe('revoke action', () => {
    it('opens revoke confirmation dialog when clicking Revoke', async () => {
      renderAppKeysRoute({ keys: mockKeysRaw })

      expect(await screen.findByText('Production Key')).toBeInTheDocument()

      const revokeButtons = screen.getAllByRole('button', { name: /revoke/i })
      fireEvent.click(revokeButtons[0])

      expect(screen.getByText('Revoke Key')).toBeInTheDocument()
      expect(
        screen.getByText(/Are you sure you want to revoke the key labeled 'Production Key'/),
      ).toBeInTheDocument()
    })

    it('sends DELETE request on confirm and refreshes table', async () => {
      renderAppKeysRoute({ keys: mockKeysRaw })

      expect(await screen.findByText('Production Key')).toBeInTheDocument()

      const revokeButtons = screen.getAllByRole('button', { name: /revoke/i })
      fireEvent.click(revokeButtons[0])

      expect(screen.getByText('Revoke Key')).toBeInTheDocument()

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
        const method = init?.method || 'GET'
        if (typeof input === 'string') {
          if (input === '/api/apps/1/keys/1' && method === 'DELETE') {
            return Promise.resolve({ ok: true, json: () => Promise.resolve({}) } as Response)
          }
          if (input === '/api/app-keys' && method === 'GET') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve(mockKeysRaw),
            } as Response)
          }
        }
        return Promise.reject(new Error(`Unexpected fetch: ${input}`))
      })

      const confirmBtn = screen.getByRole('button', { name: /^revoke$/i })
      fireEvent.click(confirmBtn)

      await waitFor(() => {
        expect(screen.queryByText('Revoke Key')).not.toBeInTheDocument()
      })

      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/apps/1/keys/1',
        expect.objectContaining({ method: 'DELETE' }),
      )
    })

    it('closes dialog when cancelling', async () => {
      renderAppKeysRoute({ keys: mockKeysRaw })

      expect(await screen.findByText('Production Key')).toBeInTheDocument()

      const revokeButtons = screen.getAllByRole('button', { name: /revoke/i })
      fireEvent.click(revokeButtons[0])

      expect(screen.getByText('Revoke Key')).toBeInTheDocument()

      const cancelBtn = screen.getByRole('button', { name: /cancel/i })
      fireEvent.click(cancelBtn)

      await waitFor(() => {
        expect(screen.queryByText('Revoke Key')).not.toBeInTheDocument()
      })
    })

    it('does not show Revoke button for already revoked keys', async () => {
      renderAppKeysRoute({ keys: mockKeysRaw })

      expect(await screen.findByText('Staging Key')).toBeInTheDocument()

      const revokeButtons = screen.getAllByRole('button', { name: /revoke/i })
      expect(revokeButtons.length).toBe(2)
    })
  })

  it('does not have a Create Key button', async () => {
    renderAppKeysRoute({ keys: mockKeysRaw })

    expect(await screen.findByText('Production Key')).toBeInTheDocument()

    expect(screen.queryByRole('button', { name: /create key/i })).not.toBeInTheDocument()
  })
})
