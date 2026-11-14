import type * as AuthClientModule from '@/lib/auth-client'
import type { StorageTarget, StorageTargetResponse } from '@/types'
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
import { Route as storageTargetsRouteConfig } from '.'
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
export const mockTargetsRaw: StorageTargetResponse[] = [
  {
    id: 1,
    name: 'Production S3',
    type: 's3',
    status: 'active',
    description: 'Main production backups bucket',
    created_at: '2026-06-18T10:00:00.000Z',
    updated_at: '2026-06-18T10:00:00.000Z',
    deleted_at: null,
    s3_endpoint: 'https://s3.us-east-1.amazonaws.com',
    s3_region: 'us-east-1',
    s3_bucket: 'prod-backups',
    s3_access_key: '****AKIA',
    s3_secret_key: '****secret',
    s3_path: '/db',
    local_path: null,
    sftp_host: null,
    sftp_port: null,
    sftp_username: null,
    sftp_private_key: null,
    sftp_path: null,
  },
  {
    id: 2,
    name: 'Local Backup Storage',
    type: 'local',
    status: 'inactive',
    description: 'Local directory on the backup server',
    created_at: '2026-06-17T09:00:00.000Z',
    updated_at: '2026-06-17T09:00:00.000Z',
    deleted_at: null,
    s3_endpoint: null,
    s3_region: null,
    s3_bucket: null,
    s3_path: null,
    local_path: '/mnt/backups',
    sftp_host: null,
    sftp_port: null,
    sftp_username: null,
    sftp_path: null,
  },
  {
    id: 3,
    name: 'Offsite SFTP',
    type: 'sftp',
    status: 'active',
    description: 'SFTP storage at secure datacenter',
    created_at: '2026-06-16T08:00:00.000Z',
    updated_at: '2026-06-16T08:00:00.000Z',
    deleted_at: null,
    s3_endpoint: null,
    s3_region: null,
    s3_bucket: null,
    s3_path: null,
    local_path: null,
    sftp_host: 'sftp.secure.com',
    sftp_port: 2222,
    sftp_username: 'backup_user',
    sftp_private_key: '****PEM',
    sftp_password: '••••••••',
    sftp_path: 'var/backups',
  },
]

export function renderStorageTargetsRoute({
  targets = [],
  delay = 0,
  shouldFail = false,
}: { targets?: StorageTargetResponse[]; delay?: number; shouldFail?: boolean } = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string' && input === '/api/storage-targets') {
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
              json: () => Promise.resolve(targets),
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

  const loaderFn = storageTargetsRouteConfig.options.loader as () => Promise<{
    targetsPromise: Promise<StorageTarget[]>
  }>
  const componentFn = storageTargetsRouteConfig.options.component as never
  const errorComponentFn = storageTargetsRouteConfig.options.errorComponent as never

  const storageTargetsTestRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/storage-targets',
    loader: loaderFn,
    component: componentFn,
    errorComponent: errorComponentFn,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login Page</div>,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([storageTargetsTestRoute]),
    loginRoute,
  ])

  const history = createMemoryHistory({
    initialEntries: ['/storage-targets'],
  })

  const router = createRouter({
    routeTree,
    history,
  })

  return render(<RouterProvider router={router} />)
}
