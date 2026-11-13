import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ServiceModal } from './service-modal'
import * as createServiceModule from '@/services/create-uptime-service'
import * as updateServiceModule from '@/services/update-uptime-service'
import type { UptimeService } from '@/types/uptime'

const mockInvalidate = vi.fn().mockResolvedValue(undefined)

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({
    invalidate: mockInvalidate,
  }),
}))

describe('ServiceModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockInvalidate.mockClear()
  })

  it('renders create mode with empty fields', () => {
    render(<ServiceModal open={true} onOpenChange={vi.fn()} projectId={1} />)

    expect(screen.getByRole('heading', { name: 'Create Service' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Service Name/i)).toHaveValue('')
    expect(screen.getByLabelText(/Description/i)).toHaveValue('')
  })

  it('renders edit mode with pre-filled fields', () => {
    const existingService: UptimeService = {
      id: 20,
      projectId: 1,
      name: 'Auth API',
      slug: 'auth-api',
      description: 'Token issuer',
      createdAt: '2026-11-12T00:00:00.000Z',
      updatedAt: '2026-11-12T00:00:00.000Z',
    }

    render(
      <ServiceModal open={true} onOpenChange={vi.fn()} projectId={1} service={existingService} />,
    )

    expect(screen.getByRole('heading', { name: 'Edit Service' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Service Name/i)).toHaveValue('Auth API')
    expect(screen.getByLabelText(/Description/i)).toHaveValue('Token issuer')
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument()
  })

  it('calls createUptimeService and invalidates on success', async () => {
    const onOpenChange = vi.fn()
    const onSuccess = vi.fn()

    const spy = vi.spyOn(createServiceModule, 'createUptimeService').mockResolvedValueOnce({
      success: true,
      data: {
        id: 21,
        projectId: 1,
        name: 'Billing Gateway',
        slug: 'billing-gateway',
        description: null,
        createdAt: '2026-11-12T00:00:00.000Z',
        updatedAt: '2026-11-12T00:00:00.000Z',
      },
    })

    render(
      <ServiceModal open={true} onOpenChange={onOpenChange} projectId={1} onSuccess={onSuccess} />,
    )

    fireEvent.change(screen.getByLabelText(/Service Name/i), {
      target: { value: 'Billing Gateway' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Service' }))

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(1, {
        name: 'Billing Gateway',
        description: null,
      })
      expect(mockInvalidate).toHaveBeenCalled()
      expect(onSuccess).toHaveBeenCalled()
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  it('calls updateUptimeService in edit mode', async () => {
    const onOpenChange = vi.fn()
    const onSuccess = vi.fn()

    const existingService: UptimeService = {
      id: 20,
      projectId: 1,
      name: 'Auth API',
      slug: 'auth-api',
      description: 'Old desc',
      createdAt: '2026-11-12T00:00:00.000Z',
      updatedAt: '2026-11-12T00:00:00.000Z',
    }

    const spy = vi.spyOn(updateServiceModule, 'updateUptimeService').mockResolvedValueOnce({
      success: true,
      data: {
        ...existingService,
        name: 'Auth Gateway',
      },
    })

    render(
      <ServiceModal
        open={true}
        onOpenChange={onOpenChange}
        projectId={1}
        service={existingService}
        onSuccess={onSuccess}
      />,
    )

    fireEvent.change(screen.getByLabelText(/Service Name/i), {
      target: { value: 'Auth Gateway' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(20, {
        name: 'Auth Gateway',
        description: 'Old desc',
      })
      expect(mockInvalidate).toHaveBeenCalled()
      expect(onSuccess).toHaveBeenCalled()
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  it('displays field errors from server', async () => {
    vi.spyOn(createServiceModule, 'createUptimeService').mockResolvedValueOnce({
      success: false,
      error: 'Validation failed',
      fieldErrors: {
        name: ['Service name must be unique within project'],
      },
    })

    render(<ServiceModal open={true} onOpenChange={vi.fn()} projectId={1} />)

    fireEvent.change(screen.getByLabelText(/Service Name/i), {
      target: { value: 'Duplicate Svc' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Service' }))

    await waitFor(() => {
      expect(screen.getByText('Service name must be unique within project')).toBeInTheDocument()
    })
  })
})
