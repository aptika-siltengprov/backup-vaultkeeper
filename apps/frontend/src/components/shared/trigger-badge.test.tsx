import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TriggerBadge } from './trigger-badge'

describe('TriggerBadge', () => {
  it('renders "Manual" badge for manual trigger', () => {
    render(<TriggerBadge triggeredBy="manual" />)

    const badge = screen.getByText('Manual')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveAttribute('data-slot', 'status-badge')
    expect(badge.className).toContain('bg-muted')
  })

  it('renders "Scheduled" badge for scheduled trigger', () => {
    render(<TriggerBadge triggeredBy="scheduled" />)

    const badge = screen.getByText('Scheduled')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveAttribute('data-slot', 'status-badge')
    expect(badge.className).toContain('bg-info/15')
  })

  it('renders "Self" badge for self trigger', () => {
    render(<TriggerBadge triggeredBy="self" />)

    const badge = screen.getByText('Self')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveAttribute('data-slot', 'status-badge')
    expect(badge.className).toContain('bg-success/15')
  })
})
