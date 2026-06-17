import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './confirm-dialog'

describe('ConfirmDialog', () => {
  const defaultProps = {
    open: true,
    onOpenChange: vi.fn(),
    title: 'Delete App',
    description: 'Are you sure you want to delete Gitea? This cannot be undone.',
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
  }

  it('renders title and description', () => {
    render(<ConfirmDialog {...defaultProps} />)

    expect(screen.getByText('Delete App')).toBeInTheDocument()
    expect(
      screen.getByText('Are you sure you want to delete Gitea? This cannot be undone.'),
    ).toBeInTheDocument()
  })

  it('renders default button text when no custom text is provided', () => {
    render(<ConfirmDialog {...defaultProps} />)

    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('renders custom button text', () => {
    render(<ConfirmDialog {...defaultProps} confirmText="Delete" cancelText="Go back" />)

    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go back' })).toBeInTheDocument()
  })

  it('calls onConfirm when confirm button is clicked', () => {
    const onConfirm = vi.fn()
    render(<ConfirmDialog {...defaultProps} onConfirm={onConfirm} />)

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('calls onCancel and onOpenChange(false) when cancel button is clicked', () => {
    const onCancel = vi.fn()
    const onOpenChange = vi.fn()
    render(<ConfirmDialog {...defaultProps} onCancel={onCancel} onOpenChange={onOpenChange} />)

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('does not render dialog content when open is false', () => {
    render(<ConfirmDialog {...defaultProps} open={false} />)

    expect(screen.queryByText('Delete App')).not.toBeInTheDocument()
  })

  it('calls onOpenChange(false) when Escape key is pressed', () => {
    const onOpenChange = vi.fn()
    render(<ConfirmDialog {...defaultProps} onOpenChange={onOpenChange} />)

    fireEvent.keyDown(screen.getByText('Delete App'), { key: 'Escape' })

    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('renders spinner and disables confirm button when loading is true', () => {
    const onConfirm = vi.fn()
    render(<ConfirmDialog {...defaultProps} onConfirm={onConfirm} loading={true} />)

    const confirmButton = screen.getByRole('button', { name: 'Confirm' })
    expect(confirmButton).toBeDisabled()
    expect(confirmButton.querySelector('.animate-spin')).toBeInTheDocument()

    fireEvent.click(confirmButton)
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
