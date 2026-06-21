import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { FieldWrapper } from './field-wrapper'
import { mergeErrors, getFieldErrors } from '@/components/shared/field-errors'

describe('getFieldErrors', () => {
  it('maps string errors', () => {
    expect(getFieldErrors(['Required', 'Too long'])).toEqual([
      { message: 'Required' },
      { message: 'Too long' },
    ])
  })

  it('maps object errors with message property', () => {
    expect(getFieldErrors([{ message: 'Invalid' }, { message: 'Too short' }])).toEqual([
      { message: 'Invalid' },
      { message: 'Too short' },
    ])
  })

  it('maps object errors without message property', () => {
    expect(getFieldErrors([{ code: 'CUSTOM' }, 'Required'])).toEqual([
      { message: '[object Object]' },
      { message: 'Required' },
    ])
  })

  it('handles empty array', () => {
    expect(getFieldErrors([])).toEqual([])
  })

  it('handles Error objects by extracting .message', () => {
    expect(getFieldErrors([new Error('Something went wrong')])).toEqual([
      { message: 'Something went wrong' },
    ])
  })
})

describe('mergeErrors', () => {
  it('merges form API errors with server errors', () => {
    expect(mergeErrors(['Required'], ['Server says no'])).toEqual([
      { message: 'Required' },
      { message: 'Server says no' },
    ])
  })

  it('handles no server errors', () => {
    expect(mergeErrors(['Required'])).toEqual([{ message: 'Required' }])
  })

  it('handles undefined server errors', () => {
    expect(mergeErrors(['Required'], undefined)).toEqual([{ message: 'Required' }])
  })

  it('handles empty arrays', () => {
    expect(mergeErrors([])).toEqual([])
  })

  it('handles both empty', () => {
    expect(mergeErrors([], [])).toEqual([])
  })
})

describe('FieldWrapper', () => {
  it('renders label and children', () => {
    render(
      <FieldWrapper label="Name">
        <input id="name" />
      </FieldWrapper>,
    )
    expect(screen.getByText('Name')).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toBeInTheDocument()
  })

  it('renders errors', () => {
    render(
      <FieldWrapper label="Name" errors={[{ message: 'Required' }]}>
        <input id="name" />
      </FieldWrapper>,
    )
    expect(screen.getByText('Required')).toBeInTheDocument()
  })

  it('renders multiple errors', () => {
    render(
      <FieldWrapper label="Name" errors={[{ message: 'Required' }, { message: 'Too long' }]}>
        <input id="name" />
      </FieldWrapper>,
    )
    expect(screen.getByText('Required')).toBeInTheDocument()
    expect(screen.getByText('Too long')).toBeInTheDocument()
  })

  it('renders no error element when errors are empty', () => {
    const { container } = render(
      <FieldWrapper label="Name" errors={[]}>
        <input id="name" />
      </FieldWrapper>,
    )
    expect(container.querySelector('[role="alert"]')).not.toBeInTheDocument()
  })

  it('renders no error element when errors is undefined', () => {
    const { container } = render(
      <FieldWrapper label="Name">
        <input id="name" />
      </FieldWrapper>,
    )
    expect(container.querySelector('[role="alert"]')).not.toBeInTheDocument()
  })

  it('sets data-invalid when invalid is true', () => {
    render(
      <FieldWrapper label="Name" invalid={true}>
        <input id="name" />
      </FieldWrapper>,
    )
    const fieldElement = screen.getByText('Name').closest('[data-invalid]')
    expect(fieldElement).toHaveAttribute('data-invalid', 'true')
  })

  it('does not set data-invalid when invalid is false', () => {
    render(
      <FieldWrapper label="Name" invalid={false}>
        <input id="name" />
      </FieldWrapper>,
    )
    const fieldElement = screen.getByText('Name').closest('[data-invalid]')
    expect(fieldElement).not.toBeInTheDocument()
  })

  it('does not set data-invalid when invalid is undefined', () => {
    render(
      <FieldWrapper label="Name">
        <input id="name" />
      </FieldWrapper>,
    )
    const fieldElement = screen.getByText('Name').closest('[data-invalid]')
    expect(fieldElement).not.toBeInTheDocument()
  })
})
