import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ProjectAvatar } from './project-avatar'

describe('ProjectAvatar', () => {
  it('renders uploaded logo image when logoPath is provided', () => {
    render(<ProjectAvatar name="Alpha" logoPath="/uploads/logos/alpha.png" />)
    const img = screen.getByRole('img', { name: 'Alpha' })
    expect(img).toHaveAttribute('src', '/uploads/logos/alpha.png')
  })

  it('falls back to a deterministic DiceBear identicon data URI when logoPath is null', () => {
    const { rerender } = render(<ProjectAvatar name="Alpha" logoPath={null} />)
    const img1 = screen.getByRole('img', { name: 'Alpha' })
    const src1 = img1.getAttribute('src')
    expect(src1).toMatch(/^data:image\/svg\+xml/)

    rerender(<ProjectAvatar name="Alpha" logoPath={null} />)
    expect(screen.getByRole('img', { name: 'Alpha' }).getAttribute('src')).toBe(src1)

    rerender(<ProjectAvatar name="Beta" logoPath={null} />)
    expect(screen.getByRole('img', { name: 'Beta' }).getAttribute('src')).not.toBe(src1)
  })
})
