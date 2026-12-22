import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GitCredential } from '../types/git-credential-types'

const mockFetchGitCredentials = vi.fn()
const mockCreateGitCredential = vi.fn()
const mockUpdateGitCredential = vi.fn()
const mockDeleteGitCredential = vi.fn()

vi.mock('../api/git-credentials-api', () => ({
  fetchGitCredentials: (...args: unknown[]) => mockFetchGitCredentials(...args),
  createGitCredential: (...args: unknown[]) => mockCreateGitCredential(...args),
  updateGitCredential: (...args: unknown[]) => mockUpdateGitCredential(...args),
  deleteGitCredential: (...args: unknown[]) => mockDeleteGitCredential(...args),
}))

const { GitCredentialsDialog } = await import('./git-credentials-dialog')

const sampleCredential: GitCredential = {
  id: 1,
  label: 'GitHub Personal',
  username: 'octocat',
  allowedOrigin: 'https://github.com',
  hasToken: true,
  tokenMasked: '••••••••',
  createdAt: '2026-12-20T09:00:00.000Z',
  updatedAt: '2026-12-20T09:00:00.000Z',
}

describe('GitCredentialsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lists existing credentials with masked token indicator and shows empty state when none exist', async () => {
    mockFetchGitCredentials.mockResolvedValueOnce([])

    const { rerender } = render(<GitCredentialsDialog open onOpenChange={vi.fn()} />)

    expect(await screen.findByText(/No Git credentials saved yet/i)).toBeInTheDocument()

    mockFetchGitCredentials.mockResolvedValueOnce([sampleCredential])
    rerender(<GitCredentialsDialog open={false} onOpenChange={vi.fn()} />)
    rerender(<GitCredentialsDialog open onOpenChange={vi.fn()} />)

    expect(await screen.findByText('GitHub Personal')).toBeInTheDocument()
    expect(screen.getByText(/https:\/\/github\.com/)).toBeInTheDocument()
    expect(screen.getByText(/octocat/)).toBeInTheDocument()
    expect(screen.getByText('••••••••')).toBeInTheDocument()
  })

  it('validates and creates a new Git credential', async () => {
    mockFetchGitCredentials.mockResolvedValueOnce([])
    mockCreateGitCredential.mockResolvedValueOnce({
      success: true,
      data: sampleCredential,
    })

    render(<GitCredentialsDialog open onOpenChange={vi.fn()} />)
    await screen.findByText(/No Git credentials saved yet/i)

    fireEvent.click(screen.getByRole('button', { name: /add credential/i }))

    expect(screen.getByText(/normalized to https:\/\//i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /save credential/i }))
    expect(await screen.findByText('Label is required')).toBeInTheDocument()
    expect(screen.getByText('Allowed origin is required')).toBeInTheDocument()
    expect(screen.getByText('Token is required')).toBeInTheDocument()
    expect(mockCreateGitCredential).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText(/label/i), { target: { value: 'GitHub Personal' } })
    fireEvent.change(screen.getByLabelText(/allowed origin/i), {
      target: { value: 'github.com' },
    })
    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'octocat' } })
    fireEvent.change(screen.getByLabelText(/access token/i), {
      target: { value: 'ghp_secret123' },
    })

    fireEvent.click(screen.getByRole('button', { name: /save credential/i }))

    await waitFor(() => {
      expect(mockCreateGitCredential).toHaveBeenCalledWith({
        label: 'GitHub Personal',
        allowedOrigin: 'github.com',
        username: 'octocat',
        token: 'ghp_secret123',
      })
    })

    expect(await screen.findByText('GitHub Personal')).toBeInTheDocument()
  })

  it('updates label and rotates token without requiring token when unchanged', async () => {
    mockFetchGitCredentials.mockResolvedValueOnce([sampleCredential])
    mockUpdateGitCredential.mockResolvedValueOnce({
      success: true,
      data: {
        ...sampleCredential,
        label: 'GitHub Work',
        updatedAt: '2026-12-21T10:00:00.000Z',
      },
    })

    render(<GitCredentialsDialog open onOpenChange={vi.fn()} />)
    await screen.findByText('GitHub Personal')

    fireEvent.click(screen.getByRole('button', { name: /edit github personal/i }))

    fireEvent.change(screen.getByLabelText(/label/i), { target: { value: 'GitHub Work' } })
    fireEvent.change(screen.getByLabelText(/new access token/i), {
      target: { value: 'ghp_rotated_456' },
    })

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() => {
      expect(mockUpdateGitCredential).toHaveBeenCalledWith(1, {
        label: 'GitHub Work',
        allowedOrigin: 'https://github.com',
        username: 'octocat',
        token: 'ghp_rotated_456',
      })
    })

    expect(await screen.findByText('GitHub Work')).toBeInTheDocument()
  })

  it('confirms before deleting a credential and removes it on confirm', async () => {
    mockFetchGitCredentials.mockResolvedValueOnce([sampleCredential])
    mockDeleteGitCredential.mockResolvedValueOnce({
      success: true,
      data: { message: 'Git credential deleted successfully' },
    })

    render(<GitCredentialsDialog open onOpenChange={vi.fn()} />)
    await screen.findByText('GitHub Personal')

    fireEvent.click(screen.getByRole('button', { name: /delete github personal/i }))

    const confirmDialog = await screen.findByRole('alertdialog')
    expect(within(confirmDialog).getByText(/Delete Git Credential/i)).toBeInTheDocument()
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => {
      expect(mockDeleteGitCredential).toHaveBeenCalledWith(1)
    })

    expect(await screen.findByText(/No Git credentials saved yet/i)).toBeInTheDocument()
  })

  it('displays a 409 duplicate-label server error in the form', async () => {
    mockFetchGitCredentials.mockResolvedValueOnce([sampleCredential])
    mockCreateGitCredential.mockResolvedValueOnce({
      success: false,
      error: 'A Git credential with that label already exists',
    })

    render(<GitCredentialsDialog open onOpenChange={vi.fn()} />)
    await screen.findByText('GitHub Personal')

    fireEvent.click(screen.getByRole('button', { name: /add credential/i }))
    fireEvent.change(screen.getByLabelText(/label/i), { target: { value: 'GitHub Personal' } })
    fireEvent.change(screen.getByLabelText(/allowed origin/i), {
      target: { value: 'https://github.com' },
    })
    fireEvent.change(screen.getByLabelText(/access token/i), {
      target: { value: 'ghp_duplicate_123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /save credential/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('A Git credential with that label already exists')
  })

  it('surfaces 409 origin-mismatch errors cleanly when editing allowed origin', async () => {
    mockFetchGitCredentials.mockResolvedValueOnce([sampleCredential])
    mockUpdateGitCredential.mockResolvedValueOnce({
      success: false,
      error:
        'Cannot update allowed_origin to https://gitlab.com because 2 linked dependency target(s) have a different repository origin',
    })

    render(<GitCredentialsDialog open onOpenChange={vi.fn()} />)
    await screen.findByText('GitHub Personal')

    fireEvent.click(screen.getByRole('button', { name: /edit github personal/i }))
    fireEvent.change(screen.getByLabelText(/allowed origin/i), {
      target: { value: 'gitlab.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/2 linked dependency target/i)
    expect(alert).toHaveTextContent('https://gitlab.com')
  })
})
