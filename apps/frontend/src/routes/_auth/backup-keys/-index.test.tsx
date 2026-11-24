import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import type { GlobalAppKey } from '@/features/backup'

const listAllAppKeysMock = vi.fn()

vi.mock('@/features/backup', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/backup')>()
  return {
    ...actual,
    fetchGlobalKeys: (...args: unknown[]) => listAllAppKeysMock(...args),
  }
})

const { BackupKeysPage } = await import('./index')

const mockKeys: GlobalAppKey[] = [
  {
    id: 1,
    appId: 42,
    appName: 'MeeAtWork',
    label: 'CI Key',
    keyPrefix: 'maw_live_abc',
    createdAt: '2026-01-01T00:00:00.000Z',
    lastUsedAt: null,
    revokedAt: null,
  },
]

function renderBackupKeysPage() {
  const rootRoute = createRootRoute()
  const keysRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/backup-keys',
    loader: () => ({ keysPromise: listAllAppKeysMock() }),
    component: BackupKeysPage,
  })
  const projectDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/$projectId',
    component: () => <div>Project Detail</div>,
  })
  const routeTree = rootRoute.addChildren([keysRoute, projectDetailRoute])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/backup-keys'] }),
  })
  return render(<RouterProvider router={router} />)
}

describe('BackupKeysPage', () => {
  beforeEach(() => {
    listAllAppKeysMock.mockReset()
  })

  it('lists all backup keys across active projects with links to /projects/$projectId?tab=backups', async () => {
    listAllAppKeysMock.mockResolvedValue(mockKeys)

    renderBackupKeysPage()

    expect(await screen.findByText('CI Key')).toBeInTheDocument()
    const projectLink = screen.getByRole('link', { name: 'MeeAtWork' })
    expect(projectLink).toHaveAttribute('href', '/projects/42?tab=backups')
  })
})
