import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import type { ProjectDetails } from '@/features/projects'

const getProjectMock = vi.fn()
const listStorageTargetsMock = vi.fn()
const listAppKeysMock = vi.fn()
const listBackupJobsMock = vi.fn()
const listVerificationsMock = vi.fn()
const regenerateProjectTriggerTokenMock = vi.fn()

vi.mock('@/features/projects', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/projects')>()
  return {
    ...actual,
    getProject: (...args: unknown[]) => getProjectMock(...args),
  }
})

vi.mock('@/features/backup', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/backup')>()
  return {
    ...actual,
    listStorageTargets: (...args: unknown[]) => listStorageTargetsMock(...args),
    fetchAppKeys: (...args: unknown[]) => listAppKeysMock(...args),
    listBackupJobs: (...args: unknown[]) => listBackupJobsMock(...args),
    fetchFileVerifications: (...args: unknown[]) => listVerificationsMock(...args),
    regenerateProjectTriggerToken: (...args: unknown[]) =>
      regenerateProjectTriggerTokenMock(...args),
  }
})

const { BackupProjectDetailPage } = await import('./$projectId')

function makeProject(overrides: Partial<ProjectDetails> = {}): ProjectDetails {
  return {
    id: 1,
    name: 'MeeAtWork',
    key: 'MAW',
    emoji: '🚀',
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
    activeTaskCount: 0,
    archivedTaskCount: 0,
    ...overrides,
  }
}

function renderDetailPage() {
  const rootRoute = createRootRoute()
  const detailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/backups/projects/$projectId',
    component: BackupProjectDetailPage,
  })
  const routeTree = rootRoute.addChildren([detailRoute])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/backups/projects/1'] }),
  })
  return render(<RouterProvider router={router} />)
}

describe('BackupProjectDetailPage', () => {
  beforeEach(() => {
    getProjectMock.mockReset()
    listStorageTargetsMock.mockReset()
    listAppKeysMock.mockReset()
    listBackupJobsMock.mockReset()
    listVerificationsMock.mockReset()
    regenerateProjectTriggerTokenMock.mockReset()

    listStorageTargetsMock.mockResolvedValue([])
    listAppKeysMock.mockResolvedValue([])
    listBackupJobsMock.mockResolvedValue({ data: [], total: 0 })
    listVerificationsMock.mockResolvedValue([])
  })

  it('disables Trigger Backup with explanation when no webhook url is configured', async () => {
    getProjectMock.mockResolvedValue(makeProject({ url: null }))

    renderDetailPage()

    const triggerBtn = await screen.findByRole('button', { name: /trigger backup/i })
    expect(triggerBtn).toBeDisabled()
    expect(screen.getByText(/configure a webhook url/i)).toBeInTheDocument()
  })

  it('regenerates trigger token on demand and displays it', async () => {
    getProjectMock.mockResolvedValue(
      makeProject({ url: 'https://maw.example.com/hook', hasTriggerToken: true }),
    )
    regenerateProjectTriggerTokenMock.mockResolvedValue({
      success: true,
      data: { triggerToken: 'tok_regen_999' },
    })

    renderDetailPage()

    const regenBtn = await screen.findByRole('button', { name: /regenerate trigger token/i })
    fireEvent.click(regenBtn)

    await waitFor(() => {
      expect(regenerateProjectTriggerTokenMock).toHaveBeenCalledWith(1)
    })
    expect(await screen.findByText('tok_regen_999')).toBeInTheDocument()
  })
})
