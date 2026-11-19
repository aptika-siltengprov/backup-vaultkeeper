import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AppModal } from './app-modal'

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ invalidate: vi.fn() }),
}))

vi.mock('@/services/storage-targets-api', () => ({
  list: vi.fn().mockResolvedValue([]),
}))

vi.mock('@/services/create-app', () => ({
  createApp: vi.fn(),
}))

vi.mock('@/services/update-app', () => ({
  updateApp: vi.fn(),
}))

describe('AppModal', () => {
  it('renders Backup Schedule (UTC) and Verification Schedule (UTC) labels', async () => {
    render(<AppModal isOpen={true} onOpenChange={vi.fn()} mode="create" />)

    expect(await screen.findByText('Backup Schedule (UTC)')).toBeInTheDocument()
    expect(screen.getByText('Verification Schedule (UTC)')).toBeInTheDocument()
  })
})
