import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import type { Project } from '@/features/projects'
import type { StorageTarget } from '@/features/backup'
import { PageHeaderProvider } from '@/components/shared/page-header-provider'
import { NavbarPageAction, NavbarPageInfo } from '@/routes/_auth'

const listProjectsMock = vi.fn()
const listStorageTargetsMock = vi.fn()

vi.mock('@/features/projects', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/projects')>()
  return {
    ...actual,
    listProjects: (...args: unknown[]) => listProjectsMock(...args),
  }
})

vi.mock('@/features/backup/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/backup/api')>()
  return {
    ...actual,
    listStorageTargets: (...args: unknown[]) => listStorageTargetsMock(...args),
  }
})

vi.mock('@/features/backup', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/backup')>()
  return {
    ...actual,
    listStorageTargets: (...args: unknown[]) => listStorageTargetsMock(...args),
  }
})

const { Route } = await import('./index')
const BackupsProjectsPage = Route.options.component!

const projects: Project[] = [
  {
    id: 1,
    name: 'MeeAtWork',
    key: 'MAW',
    emoji: '🚀',
    description: 'Main app',
    overviewMarkdown: '',
    logoPath: null,
    url: 'https://maw.example.com/hook',
    hasTriggerToken: true,
    defaultStorageTargetId: 10,
    backupSchedule: '0 2 * * *',
    verificationSchedule: '0 4 * * *',
    tags: ['prod', 'core'],
    taskSeq: 0,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 2,
    name: 'Unconfigured App',
    key: 'UNC',
    emoji: '📦',
    description: null,
    overviewMarkdown: '',
    logoPath: null,
    url: null,
    hasTriggerToken: false,
    defaultStorageTargetId: null,
    backupSchedule: null,
    verificationSchedule: null,
    tags: [],
    taskSeq: 0,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
]

const storageTargets: StorageTarget[] = [
  {
    id: 10,
    name: 'Primary S3',
    type: 's3',
    config: { bucket: 'backups', region: 'us-east-1', accessKeyId: 'k', secretAccessKey: 's' },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  } as unknown as StorageTarget,
]

function renderPage() {
  const rootRoute = createRootRoute({
    component: () => (
      <PageHeaderProvider>
        <NavbarPageInfo />
        <NavbarPageAction />
        <Outlet />
      </PageHeaderProvider>
    ),
  })
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/backups/projects',
    component: BackupsProjectsPage,
  })
  const detailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/backups/projects/$projectId',
    component: () => <div>Detail</div>,
  })
  const routeTree = rootRoute.addChildren([indexRoute, detailRoute])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/backups/projects'] }),
  })
  return render(<RouterProvider router={router} />)
}

describe('BackupsProjectsPage', () => {
  beforeEach(() => {
    listProjectsMock.mockReset()
    listStorageTargetsMock.mockReset()
  })

  it('renders active projects with key, tags, webhook url or unconfigured state, storage target, and schedules', async () => {
    listProjectsMock.mockResolvedValue(projects)
    listStorageTargetsMock.mockResolvedValue(storageTargets)

    renderPage()

    expect(await screen.findByText('MeeAtWork')).toBeInTheDocument()
    expect(screen.getByText('MAW')).toBeInTheDocument()
    expect(screen.getByText('prod')).toBeInTheDocument()
    expect(screen.getByText('https://maw.example.com/hook')).toBeInTheDocument()
    expect(screen.getByText('Primary S3')).toBeInTheDocument()
    expect(screen.getByText('0 2 * * *')).toBeInTheDocument()
    expect(screen.getByText('0 4 * * *')).toBeInTheDocument()

    expect(screen.getByText('Unconfigured App')).toBeInTheDocument()
    expect(screen.getByText(/not configured/i)).toBeInTheDocument()
  })

  it('opens ProjectModal when clicking Create Project', async () => {
    listProjectsMock.mockResolvedValue(projects)
    listStorageTargetsMock.mockResolvedValue(storageTargets)

    renderPage()

    const createBtn = await screen.findByRole('button', { name: /create project/i })
    fireEvent.click(createBtn)

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })
  })
})
