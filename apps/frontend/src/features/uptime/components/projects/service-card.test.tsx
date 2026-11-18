import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ServiceCard } from './service-card.js'
import type { UptimeService } from '../../types/index.js'

const mockService: UptimeService = {
  id: 12,
  projectId: 3,
  name: 'Gateway API',
  description: 'Public API gateway',
  healthState: 'UP',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
}

describe('ServiceCard', () => {
  it('calls onAddMonitor without toggling when Add Monitor is clicked', () => {
    const onToggle = vi.fn()
    const onAddMonitor = vi.fn()

    render(
      <ServiceCard
        service={mockService}
        monitors={[]}
        isCollapsed={false}
        onToggle={onToggle}
        onAddMonitor={onAddMonitor}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    )

    const addBtn = screen.getByRole('button', { name: /add monitor to gateway api/i })
    fireEvent.click(addBtn)

    expect(onAddMonitor).toHaveBeenCalledTimes(1)
    expect(onToggle).not.toHaveBeenCalled()
  })

  it('does not render Add Monitor button when onAddMonitor is omitted', () => {
    render(
      <ServiceCard
        service={mockService}
        monitors={[]}
        isCollapsed={false}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    )

    expect(screen.queryByRole('button', { name: /add monitor/i })).not.toBeInTheDocument()
  })
})
