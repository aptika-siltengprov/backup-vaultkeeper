import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PageWrapper } from './page-wrapper'

describe('PageWrapper', () => {
  it('renders children with default space-y-6 and no padding', () => {
    render(
      <PageWrapper data-testid="wrapper">
        <div>Child content</div>
      </PageWrapper>,
    )

    const wrapper = screen.getByTestId('wrapper')
    expect(wrapper).toBeInTheDocument()
    expect(wrapper).toHaveClass('space-y-6')
    expect(wrapper).toHaveAttribute('data-slot', 'page-wrapper')
    expect(wrapper.className).not.toMatch(/\bp-\d+/)
    expect(wrapper.className).not.toMatch(/\bpy-\d+/)
    expect(wrapper.className).not.toMatch(/\bpx-\d+/)
  })

  it('allows merging custom className', () => {
    render(
      <PageWrapper data-testid="wrapper" className="min-w-0">
        <div>Child content</div>
      </PageWrapper>,
    )

    const wrapper = screen.getByTestId('wrapper')
    expect(wrapper).toHaveClass('space-y-6')
    expect(wrapper).toHaveClass('min-w-0')
  })
})
