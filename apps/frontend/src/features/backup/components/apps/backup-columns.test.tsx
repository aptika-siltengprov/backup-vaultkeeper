import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BackupRowActions, getBackupColumns } from './backup-columns'
import type { BackupJob } from '@/types'

// Mock the services that BackupRowActions imports
vi.mock('@/services/trigger-backup', () => ({
  triggerBackup: vi.fn(),
}))
vi.mock('@/services/cancel-backup-job', () => ({
  cancelBackupJob: vi.fn(),
}))
vi.mock('@/services/verify-backup-file', () => ({
  verifyBackupFile: vi.fn(),
}))
vi.mock('./backup-detail-dialog', () => ({
  BackupDetailDialog: () => <div data-testid="backup-detail-dialog" />,
}))

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

describe('BackupRowActions', () => {
  const mockJob: BackupJob = {
    id: 'bk_123',
    appId: 1,
    storageTargetId: 10,
    storageTargetName: 'S3 Target',
    triggeredBy: 'manual',
    status: 'success',
    triggeredAt: '2026-06-26T12:00:00Z',
    startedAt: '2026-06-26T12:00:01Z',
    completedAt: '2026-06-26T12:00:10Z',
    bytesUploaded: 1048576, // 1MB
    durationSeconds: 9,
    errorMessage: null,
    failureReason: null,
    callbackUrl: null,
    createdAt: '2026-06-26T12:00:00Z',
    updatedAt: '2026-06-26T12:00:10Z',
    fileName: 'backup-123.tar.gz',
    filePath: '/var/backups/backup-123.tar.gz',
  }

  const openSpy = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()

    // Mock window.open
    Object.defineProperty(window, 'open', {
      value: openSpy,
      writable: true,
      configurable: true,
    })
  })

  it('triggers download using window.open', async () => {
    // Note: We render BackupRowActions. This will require exporting it first.
    render(<BackupRowActions job={mockJob} appId={1} />)

    const downloadButton = screen.getByTitle('Download backup file')
    expect(downloadButton).toBeInTheDocument()

    // Trigger download click
    fireEvent.click(downloadButton)

    // In the new implementation, it should synchronously trigger window.open
    // and NOT invoke fetch. Let's spy on fetch too.
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    expect(openSpy).toHaveBeenCalledWith('/api/backup-jobs/bk_123/download', '_blank')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('displays formatted failureReason in the Error column', () => {
    const columns = getBackupColumns(1)
    const errorCol = columns.find(
      (col) => 'accessorKey' in col && col.accessorKey === 'errorMessage',
    )
    expect(errorCol).toBeDefined()
    const cellFn = errorCol!.cell as (ctx: { row: { original: BackupJob } }) => React.ReactNode
    const failedJob: BackupJob = {
      ...mockJob,
      status: 'failed',
      failureReason: 'lease_expired',
      errorMessage: 'Job lease expired',
    }
    render(<>{cellFn({ row: { original: failedJob } })}</>)
    expect(screen.getByText('Lease expired: Job lease expired')).toBeInTheDocument()
  })
})
