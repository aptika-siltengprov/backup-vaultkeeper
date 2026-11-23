import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Project } from '@/features/projects'
import type { StorageTarget } from '../types'

const updateProjectBackupConfigMock = vi.fn()

vi.mock('../api/project-backup-api', () => ({
  updateProjectBackupConfig: (...args: unknown[]) => updateProjectBackupConfigMock(...args),
}))

const { BackupConfigDialog } = await import('./backup-config-dialog')

function makeProject(overrides: Partial<Project> = {}): Project {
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
    ...overrides,
  }
}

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

describe('BackupConfigDialog', () => {
  beforeEach(() => {
    updateProjectBackupConfigMock.mockReset()
  })

  it('submits updated backup config and opens one-time trigger token modal when triggerToken is returned', async () => {
    const onOpenChange = vi.fn()
    const onSuccess = vi.fn()

    updateProjectBackupConfigMock.mockResolvedValue({
      success: true,
      data: makeProject({ url: 'https://backup.example.com/hook', hasTriggerToken: true }),
      triggerToken: 'tok_first_time_123',
    })

    render(
      <BackupConfigDialog
        open={true}
        onOpenChange={onOpenChange}
        project={makeProject()}
        storageTargets={storageTargets}
        onSuccess={onSuccess}
      />,
    )

    fireEvent.change(screen.getByLabelText(/webhook url/i), {
      target: { value: 'https://backup.example.com/hook' },
    })
    fireEvent.change(screen.getByLabelText(/backup schedule/i), {
      target: { value: '0 2 * * *' },
    })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() => {
      expect(updateProjectBackupConfigMock).toHaveBeenCalledWith(1, {
        url: 'https://backup.example.com/hook',
        defaultStorageTargetId: null,
        backupSchedule: '0 2 * * *',
        verificationSchedule: null,
        expectedBackupIntervalHours: null,
      })
    })

    expect(onSuccess).toHaveBeenCalled()
    expect(await screen.findByText('tok_first_time_123')).toBeInTheDocument()
  })

  it('labels Backup Schedule and Verification Schedule fields with (UTC)', () => {
    render(
      <BackupConfigDialog
        open={true}
        onOpenChange={vi.fn()}
        project={makeProject()}
        storageTargets={storageTargets}
        onSuccess={vi.fn()}
      />,
    )

    expect(screen.getByLabelText('Backup Schedule (UTC)')).toBeInTheDocument()
    expect(screen.getByLabelText('Verification Schedule (UTC)')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('https://example.com')).toBeInTheDocument()
  })

  it('rejects invalid cron expressions before submitting', async () => {
    render(
      <BackupConfigDialog
        open={true}
        onOpenChange={vi.fn()}
        project={makeProject()}
        storageTargets={storageTargets}
        onSuccess={vi.fn()}
      />,
    )

    fireEvent.change(screen.getByLabelText(/backup schedule/i), {
      target: { value: 'invalid-cron' },
    })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))

    expect(
      await screen.findByText(/Backup Schedule must be a valid 5-field UTC cron expression/i),
    ).toBeInTheDocument()
    expect(updateProjectBackupConfigMock).not.toHaveBeenCalled()
  })
})
