import type { App, AppKeyMetadataResponse, AppResponse } from '@/types'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route as appDetailRouteConfig } from './$appId'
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

const mockAppResponse: AppResponse = {
  id: 1,
  name: 'Test App',
  url: 'https://testapp.com',
  description: 'A test app description',
  status: 'active',
  logo_path: null,
  tags: ['tag1', 'tag2'],
  created_at: '2026-06-16T12:00:00.000Z',
  updated_at: '2026-06-16T12:00:00.000Z',
}

const mockKeysRaw: AppKeyMetadataResponse[] = [
  {
    id: 1,
    label: 'Production Key',
    key_prefix: 'mw_7f3a',
    last_used_at: '2026-06-17T08:00:00.000Z',
    revoked_at: null,
    created_at: '2026-06-10T12:00:00.000Z',
  },
  {
    id: 2,
    label: 'Staging Key',
    key_prefix: 'mw_a1b2',
    last_used_at: null,
    revoked_at: '2026-06-15T10:00:00.000Z',
    created_at: '2026-06-05T12:00:00.000Z',
  },
]

const manyMockKeysRaw: AppKeyMetadataResponse[] = Array.from({ length: 20 }, (_, i) => ({
  id: i + 1,
  label: `Key ${i + 1}`,
  key_prefix: `mw_${i.toString(16).padStart(4, '0')}`,
  last_used_at: i % 2 === 0 ? '2026-06-17T00:00:00.000Z' : null,
  revoked_at: i % 3 === 0 ? '2026-06-15T00:00:00.000Z' : null,
  created_at: new Date(2026, 0, i + 1).toISOString(),
}))

const getMockBackupJobs = () => [
  {
    id: 'bk_1',
    app_id: 1,
    storage_target_id: 101,
    storage_target_name: 'Default Target',
    triggered_by: 'manual',
    status: 'success',
    triggered_at: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
    started_at: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
    completed_at: new Date(Date.now() - 2.5 * 60 * 1000).toISOString(),
    bytes_uploaded: 47500544,
    duration_seconds: 45,
    error_message: null,
    callback_url: 'http://localhost/callback',
    created_at: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 2.5 * 60 * 1000).toISOString(),
  },
  {
    id: 'bk_2',
    app_id: 1,
    storage_target_id: 101,
    storage_target_name: 'Default Target',
    triggered_by: 'self',
    status: 'failed',
    triggered_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    started_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    completed_at: new Date(Date.now() - 1.9 * 60 * 60 * 1000).toISOString(),
    bytes_uploaded: 1228,
    duration_seconds: 80,
    error_message: 'Connection timed out while writing backup payload to storage target',
    callback_url: 'http://localhost/callback',
    created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 1.9 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'bk_3',
    app_id: 1,
    storage_target_id: 101,
    storage_target_name: 'Default Target',
    triggered_by: 'manual',
    status: 'rejected',
    triggered_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    started_at: null,
    completed_at: null,
    bytes_uploaded: null,
    duration_seconds: null,
    error_message: 'Agent declined webhook call with status code 504 Gateway Timeout',
    callback_url: null,
    created_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'bk_4',
    app_id: 1,
    storage_target_id: 101,
    storage_target_name: 'Default Target',
    triggered_by: 'manual',
    status: 'in_progress',
    triggered_at: new Date(Date.now() - 60 * 1000).toISOString(),
    started_at: new Date(Date.now() - 60 * 1000).toISOString(),
    completed_at: null,
    bytes_uploaded: null,
    duration_seconds: null,
    error_message: null,
    callback_url: null,
    created_at: new Date(Date.now() - 60 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 60 * 1000).toISOString(),
  },
  {
    id: 'bk_5',
    app_id: 1,
    storage_target_id: 101,
    storage_target_name: 'Default Target',
    triggered_by: 'manual',
    status: 'triggered',
    triggered_at: new Date(Date.now() - 30 * 1000).toISOString(),
    started_at: null,
    completed_at: null,
    bytes_uploaded: null,
    duration_seconds: null,
    error_message: null,
    callback_url: null,
    created_at: new Date(Date.now() - 30 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 30 * 1000).toISOString(),
  },
]

function renderAppDetailRoute({
  app = mockAppResponse,
  keys = mockKeysRaw,
  backupJobs = getMockBackupJobs(),
  delay = 0,
  shouldFail = false,
  customFetch,
}: {
  app?: AppResponse
  keys?: AppKeyMetadataResponse[]
  backupJobs?: unknown[]
  delay?: number
  shouldFail?: boolean
  customFetch?: (input: string, init?: RequestInit) => Promise<Response> | null
} = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = typeof input === 'string' ? input : ''

    if (customFetch) {
      const result = customFetch(url, init)
      if (result) return result
    }

    const resolveWithDelay = <T,>(val: T, delayMs: number): Promise<T> => {
      if (delayMs === 0) return Promise.resolve(val)
      return new Promise((resolve) => setTimeout(() => resolve(val), delayMs))
    }

    if (url === '/api/apps/1') {
      if (shouldFail) {
        return resolveWithDelay(
          {
            ok: false,
            status: 500,
            statusText: 'Internal Server Error',
          } as Response,
          delay,
        )
      }
      return resolveWithDelay(
        {
          ok: true,
          json: () => Promise.resolve(app),
        } as Response,
        delay,
      )
    }
    if (url === '/api/apps/1/keys') {
      return resolveWithDelay(
        {
          ok: true,
          json: () => Promise.resolve(keys),
        } as Response,
        delay,
      )
    }
    if (
      url.startsWith('/api/backup-jobs') &&
      !url.includes('/trigger') &&
      !url.includes('/result')
    ) {
      return resolveWithDelay(
        {
          ok: true,
          json: () => Promise.resolve(backupJobs),
        } as Response,
        delay,
      )
    }
    if (url === '/api/storage-targets') {
      return resolveWithDelay(
        {
          ok: true,
          json: () =>
            Promise.resolve([
              {
                id: 101,
                name: 'Default Target',
                type: 'local',
                status: 'active',
                created_at: 'now',
                updated_at: 'now',
                local_path: '/tmp/a',
              },
            ]),
        } as Response,
        delay,
      )
    }
    return Promise.reject(new Error(`Unexpected fetch: ${url}`))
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

  const appDetailLoader = appDetailRouteConfig.options.loader as () => Promise<{
    appPromise: Promise<App>
    keysPromise: Promise<AppKeyMetadataResponse[]>
    backupJobsPromise: Promise<unknown[]>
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

  const routeTree = rootRoute.addChildren([authRoute.addChildren([appDetailTestRoute]), loginRoute])

  const history = createMemoryHistory({
    initialEntries: ['/apps/1'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}

describe('App Detail Route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders loading state while fetching', async () => {
    renderAppDetailRoute({ delay: 1000 })

    await waitFor(() => {
      const skeletons = document.querySelectorAll('[data-slot="skeleton"]')
      expect(skeletons.length).toBeGreaterThan(0)
    })
  })

  it('renders app information correctly', async () => {
    renderAppDetailRoute()

    expect(await screen.findByText('Test App')).toBeInTheDocument()
    expect(screen.getByText('https://testapp.com')).toBeInTheDocument()
    expect(screen.getByText('A test app description')).toBeInTheDocument()
    expect(screen.getByText('active')).toBeInTheDocument()
    expect(screen.getByText('tag1')).toBeInTheDocument()
    expect(screen.getByText('tag2')).toBeInTheDocument()

    const logo = screen.getByAltText('Test App') as HTMLImageElement
    expect(logo.src).toContain('api.dicebear.com')
    expect(logo.src).toContain('seed=Test%20App')
  })

  it('renders default storage target information and badge', async () => {
    const appWithTarget: AppResponse = {
      ...mockAppResponse,
      default_storage_target_id: 42,
      default_storage_target: {
        name: 'My Default Target',
        status: 'active',
      },
    }

    renderAppDetailRoute({ app: appWithTarget })

    expect(await screen.findByText('My Default Target')).toBeInTheDocument()
    expect(screen.getByText('Default Storage Target:')).toBeInTheDocument()
    const targetInfo = screen.getByText('Default Storage Target:').closest('div')!
    expect(within(targetInfo).getByText('Active')).toBeInTheDocument()
  })

  it('renders keys table with correct columns and data', async () => {
    renderAppDetailRoute()

    expect(await screen.findByText('Production Key')).toBeInTheDocument()
    expect(screen.getByText('Staging Key')).toBeInTheDocument()

    const keyPrefixes = screen.getAllByText(/mw_/)
    expect(keyPrefixes.length).toBeGreaterThan(0)

    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByText('Revoked')).toBeInTheDocument()

    expect(screen.getByText('Label')).toBeInTheDocument()
    expect(screen.getByText('Key Prefix')).toBeInTheDocument()
    expect(screen.getAllByText('Status').length).toBeGreaterThan(0)
    expect(screen.getByText('Last Used')).toBeInTheDocument()
    expect(screen.getByText('Created')).toBeInTheDocument()
  })

  it('renders empty state when app has no keys', async () => {
    renderAppDetailRoute({ keys: [] })

    expect(await screen.findByText('No keys yet')).toBeInTheDocument()
    expect(screen.getByText('Test App')).toBeInTheDocument()
  })

  it('renders error state on fetch failure', async () => {
    renderAppDetailRoute({ shouldFail: true })

    expect(
      await screen.findByText('Failed to load app details. Please try again.'),
    ).toBeInTheDocument()
  })

  it('renders Create Key button', async () => {
    renderAppDetailRoute()

    expect(await screen.findByRole('button', { name: /create key/i })).toBeInTheDocument()
  })

  it('displays Active and Revoked status badges correctly', async () => {
    renderAppDetailRoute()

    expect(await screen.findByText('Active')).toBeInTheDocument()
    expect(screen.getByText('Revoked')).toBeInTheDocument()
  })

  it('does not show revoke button for revoked keys', async () => {
    renderAppDetailRoute()

    expect(await screen.findByText('Staging Key')).toBeInTheDocument()

    const revokeButtons = screen.getAllByRole('button', { name: /revoke/i })
    expect(revokeButtons).toHaveLength(1)
  })

  it('renders pagination when many keys exist', async () => {
    renderAppDetailRoute({ keys: manyMockKeysRaw })

    expect(await screen.findByText('Key 1')).toBeInTheDocument()
    expect(screen.getAllByText('Rows per page').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Page 1 of 2').length).toBeGreaterThan(0)
  })

  describe('Key Revocation', () => {
    it('opens confirmation dialog when revoke is clicked on an active key', async () => {
      renderAppDetailRoute()

      expect(await screen.findByText('Production Key')).toBeInTheDocument()

      const revokeButton = screen.getByRole('button', { name: /revoke/i })
      fireEvent.click(revokeButton)

      expect(screen.getByText('Revoke Key')).toBeInTheDocument()
      expect(
        screen.getByText(/Are you sure you want to revoke the key labeled 'Production Key'/),
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /^Revoke$/ })).toBeInTheDocument()
    })

    it('calls DELETE endpoint on confirm', async () => {
      renderAppDetailRoute({
        customFetch: (url, init) => {
          if (url === '/api/apps/1/keys/1' && init?.method === 'DELETE') {
            return Promise.resolve({
              ok: true,
              status: 204,
              json: () => Promise.resolve({}),
            } as Response)
          }
          return null
        },
      })

      expect(await screen.findByText('Production Key')).toBeInTheDocument()

      const revokeButton = screen.getByRole('button', { name: /revoke/i })
      fireEvent.click(revokeButton)

      const confirmButton = screen.getByRole('button', { name: /^Revoke$/ })
      fireEvent.click(confirmButton)

      await waitFor(() => {
        expect(screen.queryByText('Revoke Key')).not.toBeInTheDocument()
      })
    })

    it('displays error message in dialog on failure', async () => {
      renderAppDetailRoute({
        customFetch: (url, init) => {
          if (url === '/api/apps/1/keys/1' && init?.method === 'DELETE') {
            return Promise.resolve({
              ok: false,
              status: 500,
              json: () => Promise.resolve({ message: 'Failed to revoke key' }),
            } as Response)
          }
          return null
        },
      })

      expect(await screen.findByText('Production Key')).toBeInTheDocument()

      const revokeButton = screen.getByRole('button', { name: /revoke/i })
      fireEvent.click(revokeButton)

      const confirmButton = screen.getByRole('button', { name: /^Revoke$/ })
      fireEvent.click(confirmButton)

      expect(await screen.findByText('Failed to revoke key')).toBeInTheDocument()
      expect(screen.getByText('Revoke Key')).toBeInTheDocument()
    })

    it('revoked keys do not show a revoke button', async () => {
      renderAppDetailRoute()

      expect(await screen.findByText('Staging Key')).toBeInTheDocument()

      const revokeButtons = screen.getAllByRole('button', { name: /revoke/i })
      expect(revokeButtons).toHaveLength(1)
    })
  })

  describe('Manual Backup Trigger', () => {
    it('renders the Backups section and Trigger Backup button', async () => {
      renderAppDetailRoute()

      expect(await screen.findByRole('heading', { name: 'Backups' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /trigger backup/i })).toBeInTheDocument()
    })

    it('disables the Trigger Backup button when no active targets and no default target exist', async () => {
      // Mock storage targets to be empty, and app has no default target
      const appWithoutTarget = {
        ...mockAppResponse,
        default_storage_target_id: null,
        default_storage_target: null,
      }

      renderAppDetailRoute({
        app: appWithoutTarget,
        customFetch: (url) => {
          if (url === '/api/storage-targets') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve([]),
            } as Response)
          }
          return null
        },
      })

      const triggerBtn = await screen.findByRole('button', { name: /trigger backup/i })
      expect(triggerBtn).toBeDisabled()
    })

    it('enables the Trigger Backup button if there is a default target even if no active targets are available', async () => {
      const appWithDefault = {
        ...mockAppResponse,
        default_storage_target_id: 101,
        default_storage_target: {
          name: 'My Target',
          status: 'inactive' as const,
        },
      }

      renderAppDetailRoute({
        app: appWithDefault,
        customFetch: (url) => {
          if (url === '/api/storage-targets') {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve([]),
            } as Response)
          }
          return null
        },
      })

      const triggerBtn = await screen.findByRole('button', { name: /trigger backup/i })
      expect(triggerBtn).not.toBeDisabled()
    })

    it('opens dialog on button click and submits successfully', async () => {
      const triggerSpy = vi.fn()

      renderAppDetailRoute({
        customFetch: (url, init) => {
          if (url === '/api/backup-jobs/trigger' && init?.method === 'POST') {
            triggerSpy()
            return Promise.resolve({
              ok: true,
              headers: new Headers({ 'Content-Type': 'application/json' }),
              json: () =>
                Promise.resolve({
                  id: 'bk_999',
                  app_id: 1,
                  storage_target_id: 101,
                  triggered_by: 'manual',
                  status: 'triggered',
                  triggered_at: 'now',
                  created_at: 'now',
                  updated_at: 'now',
                }),
            } as Response)
          }
          return null
        },
      })

      const triggerBtn = await screen.findByRole('button', { name: /trigger backup/i })
      fireEvent.click(triggerBtn)

      // Dialog title should be visible
      expect(screen.getByRole('heading', { name: /^trigger backup$/i })).toBeInTheDocument()

      // Select Target from dropdown
      const select = screen.getByRole('combobox', { name: /storage target/i })
      fireEvent.click(select)

      const option = await screen.findByRole('option', { name: /Default Target/i })
      fireEvent.click(option)

      // Submit trigger backup
      const confirmTriggerBtn = screen.getByRole('button', { name: /^trigger backup$/i })
      fireEvent.click(confirmTriggerBtn)

      await waitFor(() => {
        expect(triggerSpy).toHaveBeenCalledTimes(1)
      })

      // Dialog should close
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: /^trigger backup$/i })).not.toBeInTheDocument()
      })
    })
  })

  describe('Backup History Table', () => {
    it('renders the backup history section and data table with correct columns', async () => {
      renderAppDetailRoute()

      // Header should exist
      expect(await screen.findByRole('heading', { name: 'Backups' })).toBeInTheDocument()

      // Headers of the table
      expect(screen.getAllByText('Status').length).toBeGreaterThan(0)
      expect(screen.getByText('Trigger')).toBeInTheDocument()
      expect(screen.getByText('Storage Target')).toBeInTheDocument()
      expect(screen.getByText('Triggered At')).toBeInTheDocument()
      expect(screen.getByText('Duration')).toBeInTheDocument()
      expect(screen.getByText('Size')).toBeInTheDocument()
      expect(screen.getByText('Error')).toBeInTheDocument()
    })

    it('renders the badges, durations, sizes, and relative times correctly', async () => {
      renderAppDetailRoute()

      // Status badges
      expect(await screen.findByText('Success')).toBeInTheDocument()
      expect(screen.getByText('Failed')).toBeInTheDocument()
      expect(screen.getByText('Rejected')).toBeInTheDocument()
      expect(screen.getByText('In Progress')).toBeInTheDocument()

      // Trigger type badges
      expect(screen.getAllByText('Manual').length).toBeGreaterThan(0)
      expect(screen.getByText('Self')).toBeInTheDocument()

      // Mapped storage target name
      expect(screen.getAllByText('Default Target').length).toBeGreaterThan(0)

      // Relative times
      expect(screen.getByText('3 min ago')).toBeInTheDocument()
      expect(screen.getByText('2 hours ago')).toBeInTheDocument()
      expect(screen.getByText('1 min ago')).toBeInTheDocument()

      // Formatters
      expect(screen.getByText('45s')).toBeInTheDocument()
      expect(screen.getByText('1m 20s')).toBeInTheDocument()
      expect(screen.getByText('45.3 MB')).toBeInTheDocument()
      expect(screen.getByText('1.2 KB')).toBeInTheDocument()
    })

    it('truncates error messages and sets full error message as hover title', async () => {
      renderAppDetailRoute()

      await screen.findByText('Failed')

      const errFailed = 'Connection timed out while writing backup payload to storage target'
      const errFailedTrunc = `${errFailed.substring(0, 50)}...`
      const failedErrEl = screen.getByText(errFailedTrunc)
      expect(failedErrEl).toBeInTheDocument()
      expect(failedErrEl.getAttribute('title')).toBe(errFailed)

      const errRejected = 'Agent declined webhook call with status code 504 Gateway Timeout'
      const errRejectedTrunc = `${errRejected.substring(0, 50)}...`
      const rejectedErrEl = screen.getByText(errRejectedTrunc)
      expect(rejectedErrEl).toBeInTheDocument()
      expect(rejectedErrEl.getAttribute('title')).toBe(errRejected)
    })

    it('renders empty state when no backup jobs exist', async () => {
      renderAppDetailRoute({ backupJobs: [] })

      expect(await screen.findByText('No backup history yet.')).toBeInTheDocument()
    })

    it('shows Retry button only on failed/rejected jobs, and calls trigger API on click', async () => {
      const triggerSpy = vi.fn()

      renderAppDetailRoute({
        customFetch: (url, init) => {
          if (url === '/api/backup-jobs/trigger' && init?.method === 'POST') {
            triggerSpy(JSON.parse(init.body as string))
            return Promise.resolve({
              ok: true,
              headers: new Headers({ 'Content-Type': 'application/json' }),
              json: () =>
                Promise.resolve({
                  id: 'bk_new',
                  app_id: 1,
                  storage_target_id: 101,
                  triggered_by: 'manual',
                  status: 'triggered',
                  triggered_at: 'now',
                  created_at: 'now',
                  updated_at: 'now',
                }),
            } as Response)
          }
          return null
        },
      })

      await screen.findByText('Success')

      const rows = screen.getAllByRole('row')
      const failedRow = rows.find((r) => r.textContent?.includes('Failed'))!
      const failedActionBtn = within(failedRow).getByRole('button', { name: /open menu/i })
      fireEvent.pointerDown(failedActionBtn, { button: 0 })

      const retryBtn = await screen.findByText('Retry')
      fireEvent.click(retryBtn)

      await waitFor(() => {
        expect(triggerSpy).toHaveBeenCalledTimes(1)
        expect(triggerSpy).toHaveBeenCalledWith({
          app_id: 1,
          storage_target_id: 101,
        })
      })

      expect(await screen.findByText('Backup triggered successfully')).toBeInTheDocument()
    })

    it('shows Cancel button only on triggered/in_progress jobs', async () => {
      renderAppDetailRoute()

      await screen.findByText('Success')

      const rows = screen.getAllByRole('row')

      const triggeredRow = rows.find((r) => within(r).queryByText('Triggered'))!
      const inProgressRow = rows.find((r) => within(r).queryByText('In Progress'))!
      const successRow = rows.find((r) => within(r).queryByText('Success'))!
      const failedRow = rows.find((r) => within(r).queryByText('Failed'))!
      const rejectedRow = rows.find((r) => within(r).queryByText('Rejected'))!

      expect(triggeredRow).toBeDefined()
      expect(inProgressRow).toBeDefined()
      expect(successRow).toBeDefined()
      expect(failedRow).toBeDefined()
      expect(rejectedRow).toBeDefined()

      expect(within(triggeredRow).queryByRole('button', { name: /open menu/i })).not.toBeNull()
      expect(within(inProgressRow).queryByRole('button', { name: /open menu/i })).not.toBeNull()
      expect(within(successRow).queryByRole('button', { name: /open menu/i })).toBeNull()
      expect(within(failedRow).queryByRole('button', { name: /open menu/i })).not.toBeNull()
      expect(within(rejectedRow).queryByRole('button', { name: /open menu/i })).not.toBeNull()
    })

    it('opens cancel confirm dialog and calls cancel API on confirm for in_progress job', async () => {
      const cancelSpy = vi.fn()

      renderAppDetailRoute({
        customFetch: (url, init) => {
          if (url.includes('/cancel') && init?.method === 'POST') {
            cancelSpy(url)
            return Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve({
                  id: 'bk_4',
                  app_id: 1,
                  status: 'failed',
                  error_message: 'Cancelled by user',
                }),
            } as Response)
          }
          return null
        },
      })

      await screen.findByText('Success')

      const rows = screen.getAllByRole('row')
      const inProgressRow = rows.find((r) => r.textContent?.includes('In Progress'))!
      const actionBtn = within(inProgressRow).getByRole('button', { name: /open menu/i })
      fireEvent.pointerDown(actionBtn, { button: 0 })

      const cancelBtn = await screen.findByText('Cancel')
      fireEvent.click(cancelBtn)

      await screen.findByText('Cancel Backup')
      fireEvent.click(screen.getByRole('button', { name: /cancel job/i }))

      await waitFor(() => {
        expect(cancelSpy).toHaveBeenCalledTimes(1)
        expect(cancelSpy).toHaveBeenCalledWith('/api/backup-jobs/bk_4/cancel?app_id=1')
      })

      expect(await screen.findByText('Backup job cancelled')).toBeInTheDocument()
    })
  })
})
