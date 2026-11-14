import type * as AuthClientModule from '@/lib/auth-client'
import type { App, AppKeyMetadata, AppResponse } from '@/types'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render } from '@testing-library/react'
import { vi } from 'vitest'
import { Route as appsRouteConfig } from '.'
import { Route as appDetailRouteConfig } from './$appId'
import { Route as authLayoutRoute, RootLayout } from '../../_auth'

export const mockGetSession = vi.fn()

vi.mock(
  import('@/lib/auth-client'),
  () =>
    ({
      authClient: {
        getSession: () => mockGetSession(),
        signOut: () => Promise.resolve(),
      },
      useSession: () => ({ data: null, isPending: false }),
    }) as unknown as Partial<typeof AuthClientModule>,
)

export const mockAppsRaw: AppResponse[] = [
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

export const manyMockAppsRaw: AppResponse[] = Array.from({ length: 20 }, (_, i) => ({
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

export function renderAppsRoute({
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
  const AppsComponent = appsRouteConfig.options.component as never
  const AppsErrorComponent = appsRouteConfig.options.errorComponent as never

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
