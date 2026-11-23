import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ClientDocsPage } from '@/features/backup'
import type { App } from '@/features/backup'

vi.mock('@/hooks/use-page-header', () => ({
  usePageHeader: vi.fn(),
}))

const mockApps: App[] = [
  {
    id: 1,
    name: 'Billing Service',
    description: null,
    url: 'https://billing.example.com',
    status: 'active',
    logoPath: null,
    defaultStorageTargetId: 7,
    defaultStorageTarget: null,
    backupSchedule: '0 2 * * *',
    verificationSchedule: null,
    tags: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
]

describe('ClientDocsPage', () => {
  beforeEach(() => {
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    })
  })

  it('renders all client integration endpoints and config bar', () => {
    render(<ClientDocsPage apps={mockApps} />)

    expect(screen.getByText('Snippet Configuration')).toBeInTheDocument()
    expect(screen.getByText('/api/backup/trigger')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/start')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/:id/heartbeat')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/:id/upload-url')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/:id/upload?file_name=...')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/:id/result')).toBeInTheDocument()
  })

  it('updates snippets when BACKUP_KEY is edited', () => {
    render(<ClientDocsPage apps={mockApps} />)

    const keyInput = screen.getByLabelText('Backup Key (BACKUP_KEY)')
    fireEvent.change(keyInput, { target: { value: 'mw_custom_secret_123' } })

    const matches = screen.getAllByText(/mw_custom_secret_123/)
    expect(matches.length).toBeGreaterThan(0)
  })

  it('copies active snippet to clipboard when Copy is clicked', () => {
    render(<ClientDocsPage apps={mockApps} />)

    const copyButtons = screen.getAllByRole('button', { name: /copy snippet/i })
    fireEvent.click(copyButtons[0])

    expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1)
    expect(vi.mocked(navigator.clipboard.writeText).mock.calls[0][0]).toContain(
      '/api/backup-jobs/start',
    )
  })
})
