import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { CronScheduleField } from './cron-schedule-field'

function createField(
  props?: Partial<{
    value: string | null
    errors: unknown[]
    handleChange: (val: string | null) => void
    handleBlur: () => void
  }>,
) {
  return {
    name: 'backupSchedule',
    state: {
      value: props?.value ?? null,
      meta: { errors: props?.errors ?? [] },
    },
    handleBlur: props?.handleBlur ?? vi.fn(),
    handleChange: props?.handleChange ?? vi.fn(),
  }
}

describe('CronScheduleField', () => {
  it('renders label and input with placeholder', () => {
    render(<CronScheduleField label="Backup Schedule (Cron)" field={createField()} />)

    expect(screen.getByText('Backup Schedule (Cron)')).toBeInTheDocument()
    const input = screen.getByRole('textbox')
    expect(input).toBeInTheDocument()
    expect(input).toHaveAttribute('placeholder', '0 2 * * *')
  })

  it('displays current value in input', () => {
    render(
      <CronScheduleField
        label="Backup Schedule (Cron)"
        field={createField({ value: '0 2 * * *' })}
      />,
    )

    const input = screen.getByRole('textbox') as HTMLInputElement
    expect(input.value).toBe('0 2 * * *')
  })

  it('coerces empty string to null on change', () => {
    const handleChange = vi.fn()
    render(
      <CronScheduleField
        label="Backup Schedule (Cron)"
        field={createField({ value: '0 * * * *', handleChange })}
      />,
    )

    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: '' } })

    expect(handleChange).toHaveBeenCalledWith(null)
  })

  it('calls onBlur when input loses focus', () => {
    const handleBlur = vi.fn()
    render(<CronScheduleField label="Backup Schedule (Cron)" field={createField({ handleBlur })} />)

    const input = screen.getByRole('textbox')
    fireEvent.blur(input)

    expect(handleBlur).toHaveBeenCalledOnce()
  })

  it('renders preset buttons for common cron schedules', () => {
    render(<CronScheduleField label="Backup Schedule (Cron)" field={createField()} />)

    expect(screen.getByText('Hourly')).toBeInTheDocument()
    expect(screen.getByText('Daily at 2 AM')).toBeInTheDocument()
    expect(screen.getByText('Weekly on Sunday')).toBeInTheDocument()
  })

  it('clicking preset button calls handleChange with preset value', () => {
    const handleChange = vi.fn()
    render(
      <CronScheduleField label="Backup Schedule (Cron)" field={createField({ handleChange })} />,
    )

    fireEvent.click(screen.getByText('Hourly'))
    expect(handleChange).toHaveBeenCalledWith('0 * * * *')
  })

  it('clicking preset button calls clearServerError', () => {
    const clearServerError = vi.fn()
    render(
      <CronScheduleField
        label="Backup Schedule (Cron)"
        field={createField()}
        clearServerError={clearServerError}
      />,
    )

    fireEvent.click(screen.getByText('Hourly'))
    expect(clearServerError).toHaveBeenCalledWith('backupSchedule')
  })

  it('displays field-level errors', () => {
    render(
      <CronScheduleField
        label="Backup Schedule (Cron)"
        field={createField({ errors: [{ message: 'Invalid cron expression' }] })}
      />,
    )

    expect(screen.getByText('Invalid cron expression')).toBeInTheDocument()
  })

  it('displays server field errors', () => {
    render(
      <CronScheduleField
        label="Backup Schedule (Cron)"
        field={createField()}
        serverFieldErrors={{ backupSchedule: ['Server says invalid'] }}
      />,
    )

    expect(screen.getByText('Server says invalid')).toBeInTheDocument()
  })

  it('calls clearServerError on input change', () => {
    const clearServerError = vi.fn()
    render(
      <CronScheduleField
        label="Backup Schedule (Cron)"
        field={createField({ value: '0 * * * *' })}
        serverFieldErrors={{ backupSchedule: ['Server error'] }}
        clearServerError={clearServerError}
      />,
    )

    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: '0 2 * * *' } })

    expect(clearServerError).toHaveBeenCalledWith('backupSchedule')
  })

  it('accepts custom presets prop', () => {
    render(
      <CronScheduleField
        label="Backup Schedule (Cron)"
        field={createField()}
        presets={[{ label: 'Custom', value: '0 0 1 * *' }]}
      />,
    )

    expect(screen.getByText('Custom')).toBeInTheDocument()
    expect(screen.queryByText('Hourly')).not.toBeInTheDocument()
  })
})
