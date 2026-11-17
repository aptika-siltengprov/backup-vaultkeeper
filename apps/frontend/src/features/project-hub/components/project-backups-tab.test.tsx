import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ProjectBackupsTab } from './project-backups-tab'

const {
  listStorageTargetsMock,
  fetchAppKeysMock,
  listBackupJobsMock,
  regenerateProjectTriggerTokenMock,
} = vi.hoisted(() => ({
  listStorageTargetsMock: vi.fn(),
  fetchAppKeysMock: vi.fn(),
  listBackupJobsMock: vi.fn(),
  regenerateProjectTriggerTokenMock: vi.fn(),
}))

vi.mock('@/features/backup', () => ({
  BackupConfigDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="backup-config-dialog" /> : null,
  CreateKeyDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="create-key-dialog" /> : null,
  TriggerBackupDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="trigger-backup-dialog" /> : null,
  getBackupColumns: () => [],
  listStorageTargets: listStorageTargetsMock,
  fetchAppKeys: fetchAppKeysMock,
  listBackupJobs: listBackupJobsMock,
  regenerateProjectTriggerToken: regenerateProjectTriggerTokenMock,
  useRevokeKey: () => ({
    revokeTarget: null,
    revokeError: null,
    loading: false,
    initiateRevoke: vi.fn(),
    handleRevokeConfirm: vi.fn(),
    handleRevokeDialogOpenChange: vi.fn(),
  }),
}))

const sampleProject = {
  id: 1,
  name: 'Alpha',
  key: 'ALP',
  url: 'https://example.com/webhook',
  defaultStorageTargetId: 10,
  hasTriggerToken: false,
} as never

describe('ProjectBackupsTab', () => {
  beforeEach(() => {
    listStorageTargetsMock.mockResolvedValue([{ id: 10, name: 'S3', status: 'active' }])
    fetchAppKeysMock.mockResolvedValue([])
    listBackupJobsMock.mockResolvedValue([])
    regenerateProjectTriggerTokenMock.mockResolvedValue({
      success: true,
      data: { triggerToken: 'tok_123' },
    })
  })

  it('defaults to Jobs sub-view and opens Trigger Backup and Configure Backup dialogs', async () => {
    render(<ProjectBackupsTab project={sampleProject} isArchived={false} />)

    await waitFor(() => {
      expect(screen.getByText('No backup history yet.')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /trigger backup/i }))
    expect(screen.getByTestId('trigger-backup-dialog')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /configure backup/i }))
    expect(screen.getByTestId('backup-config-dialog')).toBeInTheDocument()
  })

  it('switches to Keys sub-view and allows creating key and generating trigger token', async () => {
    render(<ProjectBackupsTab project={sampleProject} isArchived={false} />)

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /keys/i })).toBeInTheDocument()
    })

    const keysTab = screen.getByRole('tab', { name: /keys/i })
    fireEvent.mouseDown(keysTab)
    fireEvent.click(keysTab)
    expect(screen.getByText('No keys yet')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /create key/i }))
    expect(screen.getByTestId('create-key-dialog')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /generate trigger token/i }))
    await waitFor(() => {
      expect(screen.getByText('tok_123')).toBeInTheDocument()
    })
  })

  it('disables primary backup actions when archived', async () => {
    render(<ProjectBackupsTab project={sampleProject} isArchived={true} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /trigger backup/i })).toBeDisabled()
    })
    expect(screen.getByRole('button', { name: /configure backup/i })).toBeDisabled()
  })
})
