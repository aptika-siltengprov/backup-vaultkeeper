import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockApiFetch = vi.fn()
vi.mock('@/lib/http-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http-client')>()
  return {
    ...actual,
    apiFetch: (...args: unknown[]) => mockApiFetch(...args),
  }
})

const {
  listProjects,
  getProject,
  createProject,
  updateProject,
  archiveProject,
  restoreProject,
  deleteProject,
  listProjectTags,
  regenerateTriggerToken,
} = await import('./projects-api')

describe('projects-api', () => {
  beforeEach(() => {
    mockApiFetch.mockReset()
  })

  it('lists projects and maps snake_case fields to camelCase', async () => {
    mockApiFetch.mockResolvedValueOnce([
      {
        id: 1,
        name: 'Alpha',
        key: 'ALP',
        emoji: '🚀',
        description: null,
        overview_markdown: '# Alpha',
        logo_path: '/uploads/logos/alpha.png',
        url: 'https://example.com',
        has_trigger_token: 1,
        default_storage_target_id: 2,
        backup_schedule: '0 2 * * *',
        verification_schedule: null,
        tags: ['prod'],
        task_seq: 5,
        archived_at: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-02T00:00:00Z',
      },
    ])

    const result = await listProjects(true)

    expect(mockApiFetch).toHaveBeenCalledWith('/api/projects?includeArchived=true', {
      signal: undefined,
    })
    expect(result).toEqual([
      {
        id: 1,
        name: 'Alpha',
        key: 'ALP',
        emoji: '🚀',
        description: null,
        overviewMarkdown: '# Alpha',
        logoPath: '/uploads/logos/alpha.png',
        url: 'https://example.com',
        hasTriggerToken: true,
        defaultStorageTargetId: 2,
        backupSchedule: '0 2 * * *',
        verificationSchedule: null,
        tags: ['prod'],
        taskSeq: 5,
        archivedAt: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
      },
    ])
  })

  it('fetches a single project with task counts', async () => {
    mockApiFetch.mockResolvedValueOnce({
      id: 2,
      name: 'Beta',
      key: 'BET',
      emoji: '📦',
      description: 'Desc',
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
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      activeTaskCount: 3,
      archivedTaskCount: 1,
    })

    const result = await getProject(2)

    expect(mockApiFetch).toHaveBeenCalledWith('/api/projects/2', { signal: undefined })
    expect(result.activeTaskCount).toBe(3)
    expect(result.archivedTaskCount).toBe(1)
  })

  it('creates a project using FormData when logo file is provided', async () => {
    mockApiFetch.mockResolvedValueOnce({
      id: 3,
      name: 'Gamma',
      key: 'GAM',
      emoji: '📁',
      description: 'New',
      overviewMarkdown: '',
      logoPath: '/uploads/logos/gamma.png',
      url: null,
      hasTriggerToken: false,
      defaultStorageTargetId: null,
      backupSchedule: null,
      verificationSchedule: null,
      tags: ['web'],
      taskSeq: 0,
      archivedAt: null,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    })

    const file = new File(['png'], 'logo.png', { type: 'image/png' })
    const result = await createProject({
      name: 'Gamma',
      key: 'GAM',
      description: 'New',
      tags: ['web'],
      logo: file,
    })

    expect(mockApiFetch).toHaveBeenCalledWith('/api/projects', {
      method: 'POST',
      body: expect.any(FormData),
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.key).toBe('GAM')
    }
  })

  it('updates, archives, restores, deletes, lists tags, and regenerates trigger token', async () => {
    mockApiFetch.mockResolvedValue({
      id: 1,
      name: 'Alpha',
      key: 'ALP',
      emoji: '📁',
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
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    })

    await updateProject(1, { name: 'Alpha 2', clearLogo: true })
    expect(mockApiFetch).toHaveBeenLastCalledWith('/api/projects/1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alpha 2', clearLogo: true }),
    })

    await archiveProject(1)
    expect(mockApiFetch).toHaveBeenLastCalledWith('/api/projects/1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: true }),
    })

    await restoreProject(1)
    expect(mockApiFetch).toHaveBeenLastCalledWith('/api/projects/1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: false }),
    })

    mockApiFetch.mockResolvedValueOnce(undefined)
    await deleteProject(1)
    expect(mockApiFetch).toHaveBeenLastCalledWith('/api/projects/1', { method: 'DELETE' })

    mockApiFetch.mockResolvedValueOnce({ tags: ['prod', 'web'] })
    expect(await listProjectTags()).toEqual(['prod', 'web'])
    expect(mockApiFetch).toHaveBeenLastCalledWith('/api/projects/tags', { signal: undefined })

    mockApiFetch.mockResolvedValueOnce({ triggerToken: 'tok_123' })
    expect(await regenerateTriggerToken(1)).toEqual({
      success: true,
      data: { triggerToken: 'tok_123' },
    })
    expect(mockApiFetch).toHaveBeenLastCalledWith('/api/projects/1/trigger-token/regenerate', {
      method: 'POST',
    })

    mockApiFetch.mockRejectedValueOnce(new Error('Network error'))
    expect(await deleteProject(1)).toEqual({
      success: false,
      error: 'Network error',
    })
  })
})
