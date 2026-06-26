import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BackupRowActions } from './backup-columns'
import type { BackupJob } from '@/types'

// Mock PointerEvent, scrollIntoView and other window APIs if needed
if (typeof window !== 'undefined' && !window.PointerEvent) {
  class MockPointerEvent extends Event {
    button: number
    ctrlKey: boolean
    constructor(type: string, props: Record<string, unknown> = {}) {
      super(type, props)
      this.button = (props.button as number) || 0
      this.ctrlKey = (props.ctrlKey as boolean) || false
    }
  }
  window.PointerEvent = MockPointerEvent as unknown as typeof PointerEvent
}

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
vi.mock('@/routes/_auth/apps/-components/backup-detail-dialog', () => ({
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
    callbackUrl: null,
    createdAt: '2026-06-26T12:00:00Z',
    updatedAt: '2026-06-26T12:00:10Z',
    fileName: 'backup-123.tar.gz',
    filePath: '/var/backups/backup-123.tar.gz',
  }

  const assignSpy = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()

    // Mock window.location.assign
    Object.defineProperty(window, 'location', {
      value: {
        assign: assignSpy,
      },
      writable: true,
      configurable: true,
    })
  })

  it('triggers download using window.location.assign', async () => {
    // Note: We render BackupRowActions. This will require exporting it first.
    render(<BackupRowActions job={mockJob} appId={1} />)

    const downloadButton = screen.getByTitle('Download backup file')
    expect(downloadButton).toBeInTheDocument()

    // Trigger download click
    fireEvent.click(downloadButton)

    // In the new implementation, it should synchronously trigger window.location.assign
    // and NOT invoke fetch. Let's spy on fetch too.
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    expect(assignSpy).toHaveBeenCalledWith('/api/backup-jobs/bk_123/download')
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
