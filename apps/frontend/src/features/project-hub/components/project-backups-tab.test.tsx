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
  RegenerateTriggerDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="regenerate-trigger-dialog" /> : null,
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

  it('renders Keys section at the top and Jobs section after Keys, with controlled dialogs', async () => {
    render(
      <ProjectBackupsTab
        project={sampleProject}
        isArchived={false}
        configOpen={true}
        triggerOpen={true}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText('No keys yet')).toBeInTheDocument()
      expect(screen.getByText('No backup history yet.')).toBeInTheDocument()
    })

    const headings = screen.getAllByRole('heading', { level: 3 })
    expect(headings.map((h) => h.textContent)).toEqual(['Keys', 'Jobs'])
    expect(screen.getByTestId('backup-config-dialog')).toBeInTheDocument()
    expect(screen.getByTestId('trigger-backup-dialog')).toBeInTheDocument()
  })

  it('allows creating key and generating trigger token', async () => {
    render(<ProjectBackupsTab project={sampleProject} isArchived={false} />)

    await waitFor(() => {
      expect(screen.getByText('No keys yet')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /create key/i }))
    expect(screen.getByTestId('create-key-dialog')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /generate trigger token/i }))
    expect(screen.getByTestId('regenerate-trigger-dialog')).toBeInTheDocument()
  })

  it('disables key creation and token generation when archived', async () => {
    render(<ProjectBackupsTab project={sampleProject} isArchived={true} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /create key/i })).toBeDisabled()
    })
    expect(screen.getByRole('button', { name: /generate trigger token/i })).toBeDisabled()
  })

  it('renders Overdue Backup indicator when overdue is true', async () => {
    render(
      <ProjectBackupsTab
        project={sampleProject}
        isArchived={false}
        overdue={true}
        overdueSince="2026-11-18T00:00:00.000Z"
      />,
    )

    await waitFor(() => {
      expect(screen.getByText('Overdue Backup')).toBeInTheDocument()
    })
  })

  it('renders verification-failed warning banner when verificationStatus is failed', async () => {
    render(
      <ProjectBackupsTab
        project={sampleProject}
        isArchived={false}
        verificationStatus="failed"
        verifiedAt="2026-11-18T00:00:00.000Z"
      />,
    )

    await waitFor(() => {
      expect(screen.getByText(/Latest backup verification failed/i)).toBeInTheDocument()
    })
  })
})
