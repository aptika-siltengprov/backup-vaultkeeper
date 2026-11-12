import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TaskPriorityIndicator } from './task-priority-indicator'

describe('TaskPriorityIndicator', () => {
  it('renders icon with priority label as accessible title and aria-label', () => {
    render(<TaskPriorityIndicator priority="high" />)
    const el = screen.getByLabelText('Priority: High')
    expect(el).toBeInTheDocument()
    expect(el).toHaveAttribute('title', 'Priority: High')
  })

  it('hides text label by default', () => {
    render(<TaskPriorityIndicator priority="medium" />)
    expect(screen.queryByText('Medium')).not.toBeInTheDocument()
  })

  it('renders visible text label when showLabel is true', () => {
    render(<TaskPriorityIndicator priority="low" showLabel />)
    expect(screen.getByText('Low')).toBeInTheDocument()
  })

  it('applies custom className', () => {
    render(<TaskPriorityIndicator priority="none" className="custom-test-class" />)
    const el = screen.getByLabelText('Priority: None')
    expect(el).toHaveClass('custom-test-class')
  })
})
