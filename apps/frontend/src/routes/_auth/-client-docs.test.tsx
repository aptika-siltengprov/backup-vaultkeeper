import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ClientDocsPage } from '@/features/backup'

vi.mock('@/hooks/use-page-header', () => ({
  usePageHeader: vi.fn(),
}))

const mockProjects = [
  {
    id: 1,
    name: 'Billing Service',
    defaultStorageTargetId: 7,
  },
  {
    id: 2,
    name: 'No Target Service',
    defaultStorageTargetId: null,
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

  it('renders all client integration endpoints including /active and multipart uploads', () => {
    render(<ClientDocsPage projects={mockProjects} />)

    expect(screen.getByText('Snippet Configuration')).toBeInTheDocument()
    expect(screen.getByText('/api/backup/trigger')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/start')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/active')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/:id/heartbeat')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/:id/upload-url')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/:id/multipart-uploads')).toBeInTheDocument()
    expect(
      screen.getByText('/api/backup-jobs/:id/multipart-uploads/:uploadId/parts'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('/api/backup-jobs/:id/multipart-uploads/:uploadId/complete'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('/api/backup-jobs/:id/multipart-uploads/:uploadId/abort'),
    ).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/:id/upload?file_name=...')).toBeInTheDocument()
    expect(screen.getByText('/api/backup-jobs/:id/result')).toBeInTheDocument()
  })

  it('updates snippets when BACKUP_KEY is edited', () => {
    render(<ClientDocsPage projects={mockProjects} />)

    const keyInput = screen.getByLabelText('Backup Key (BACKUP_KEY)')
    fireEvent.change(keyInput, { target: { value: 'mw_custom_secret_123' } })

    const matches = screen.getAllByText(/mw_custom_secret_123/)
    expect(matches.length).toBeGreaterThan(0)
  })

  it('populates storage_target_id when selecting a Project and allows manual override', () => {
    render(<ClientDocsPage projects={mockProjects} />)

    const selectTrigger = screen.getByRole('combobox')
    fireEvent.click(selectTrigger)
    fireEvent.click(screen.getByRole('option', { name: 'Billing Service' }))

    const targetInput = screen.getByLabelText('Storage Target ID') as HTMLInputElement
    expect(targetInput.value).toBe('7')
    expect(screen.getAllByText(/"storage_target_id": 7/).length).toBeGreaterThan(0)

    // Project with null defaultStorageTargetId falls back to 1
    fireEvent.click(selectTrigger)
    fireEvent.click(screen.getByRole('option', { name: 'No Target Service' }))
    expect(targetInput.value).toBe('1')
    expect(screen.getAllByText(/"storage_target_id": 1/).length).toBeGreaterThan(0)

    // Manual edit updates snippets
    fireEvent.change(targetInput, { target: { value: '42' } })
    expect(screen.getAllByText(/"storage_target_id": 42/).length).toBeGreaterThan(0)
  })

  it('emits file_name and bytes_uploaded (not file_size_bytes or file_path) in /result snippets', () => {
    render(<ClientDocsPage projects={mockProjects} />)

    const copyButtons = screen.getAllByRole('button', { name: /copy snippet/i })
    const lastCopyButton = copyButtons[copyButtons.length - 1]
    fireEvent.click(lastCopyButton)

    const copied = vi.mocked(navigator.clipboard.writeText).mock.calls[0][0]
    expect(copied).toContain('/api/backup-jobs/:id/result'.replace(':id', '<job_id>'))
    expect(copied).toContain('"file_name"')
    expect(copied).toContain('"bytes_uploaded"')
    expect(copied).not.toContain('file_size_bytes')
    expect(copied).not.toContain('"file_path"')
  })

  it('copies active snippet to clipboard when Copy is clicked', () => {
    render(<ClientDocsPage projects={mockProjects} />)

    const copyButtons = screen.getAllByRole('button', { name: /copy snippet/i })
    fireEvent.click(copyButtons[0])

    expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1)
    expect(vi.mocked(navigator.clipboard.writeText).mock.calls[0][0]).toContain(
      '/api/backup-jobs/start',
    )
  })
})
