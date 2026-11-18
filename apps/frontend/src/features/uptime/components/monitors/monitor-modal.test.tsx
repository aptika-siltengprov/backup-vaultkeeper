/* eslint-disable @typescript-eslint/no-explicit-any */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MonitorModal } from './monitor-modal.js'
import * as monitorApiModule from '../../api/uptime-monitors-api.js'
import type { UptimeMonitor, UptimeProject } from '../../types/index.js'

const mockInvalidate = vi.fn().mockResolvedValue(undefined)

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({
    invalidate: mockInvalidate,
  }),
}))

const mockProjects: UptimeProject[] = [
  {
    id: 1,
    name: 'Core Platform',
    slug: 'core-platform',
    description: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    services: [
      {
        id: 10,
        projectId: 1,
        name: 'API Service',
        description: null,
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-11-01T00:00:00.000Z',
      },
    ],
  },
]

const mockExistingMonitor: UptimeMonitor = {
  id: 42,
  projectId: 1,
  projectName: 'Core Platform',
  serviceId: 10,
  serviceName: 'API Service',
  name: 'Health Check Endpoint',
  type: 'http',
  state: 'UP',
  intervalSeconds: 60,
  timeoutSeconds: 10,
  consecutiveFailures: 0,
  isPaused: false,
  isCritical: true,
  environment: 'production',
  tags: ['api', 'v1'],
  responseTimeMs: 80,
  lastCheckAt: '2026-11-12T10:00:00.000Z',
  nextCheckAt: null,
  sslDaysRemaining: null,
  sslExpiresAt: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-12T00:00:00.000Z',
  targetUrl: 'https://api.example.com/health',
  targetHost: null,
  targetPort: null,
  httpMethod: 'GET',
  httpPath: null,
  requestBody: null,
  requestHeaders: null,
  authConfig: { masked: true },
  expectedStatusCode: 200,
  responseBodyPattern: null,
  assertions: [
    {
      type: 'status_code',
      comparison: 'equals',
      expected: '200',
    },
  ],
}

describe('MonitorModal (Create & Core)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockInvalidate.mockClear()
  })

  it('renders create mode with basic settings upfront and collapsed advanced settings', () => {
    render(<MonitorModal open={true} onOpenChange={vi.fn()} projects={mockProjects} />)

    expect(screen.getByRole('heading', { name: 'Create Monitor' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Project$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Service$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Type$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Name$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Target URL/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Interval/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Critical Monitor/i)).toBeInTheDocument()

    const advancedTrigger = screen.getByRole('button', { name: /Advanced Settings/i })
    expect(advancedTrigger).toBeInTheDocument()
  })

  it('shows target host and port when type is tcp', () => {
    render(<MonitorModal open={true} onOpenChange={vi.fn()} projects={mockProjects} />)

    const typeSelect = screen.getByLabelText(/^Type$/i)
    fireEvent.change(typeSelect, { target: { value: 'tcp' } })

    expect(screen.getByLabelText(/Target Host/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Port/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/Target URL/i)).not.toBeInTheDocument()
  })

  it('disables type selector in edit mode (Immutable Type) and displays placeholder for masked auth', () => {
    render(
      <MonitorModal
        open={true}
        onOpenChange={vi.fn()}
        projects={mockProjects}
        monitor={mockExistingMonitor}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Edit Monitor' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Name$/i)).toHaveValue('Health Check Endpoint')

    const typeSelect = screen.getByLabelText(/^Type$/i)
    expect(typeSelect).toBeDisabled()

    const advancedTrigger = screen.getByRole('button', { name: /Advanced Settings/i })
    fireEvent.click(advancedTrigger)

    expect(screen.getByText(/Leave blank to keep existing secret/i)).toBeInTheDocument()
  })

  it('allows adding and removing assertions in advanced settings', async () => {
    render(<MonitorModal open={true} onOpenChange={vi.fn()} projects={mockProjects} />)

    const advancedTrigger = screen.getByRole('button', { name: /Advanced Settings/i })
    fireEvent.click(advancedTrigger)

    const addAssertionBtn = screen.getByRole('button', { name: /Add Assertion/i })
    expect(addAssertionBtn).toBeInTheDocument()

    fireEvent.click(addAssertionBtn)
    expect(screen.getByText(/Assertion 1/i)).toBeInTheDocument()

    const removeBtn = screen.getByRole('button', { name: /Remove Assertion 1/i })
    fireEvent.click(removeBtn)
    expect(screen.queryByText(/Assertion 1/i)).not.toBeInTheDocument()
  })

  it('calls createUptimeMonitor and invalidates router on successful creation', async () => {
    const onOpenChange = vi.fn()
    const onSuccess = vi.fn()

    const createSpy = vi.spyOn(monitorApiModule, 'createUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: mockExistingMonitor,
    } as any)

    render(
      <MonitorModal
        open={true}
        onOpenChange={onOpenChange}
        projects={mockProjects}
        onSuccess={onSuccess}
      />,
    )

    fireEvent.change(screen.getByLabelText(/^Project$/i), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText(/^Service$/i), { target: { value: '10' } })
    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'New Test Monitor' } })
    fireEvent.change(screen.getByLabelText(/Target URL/i), {
      target: { value: 'https://example.com/status' },
    })

    const submitBtn = screen.getByRole('button', { name: 'Create Monitor' })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 1,
          serviceId: 10,
          name: 'New Test Monitor',
          target_url: 'https://example.com/status',
        }),
      )
      expect(mockInvalidate).toHaveBeenCalled()
      expect(onOpenChange).toHaveBeenCalledWith(false)
      expect(onSuccess).toHaveBeenCalled()
    })
  })

  it('preselects project and service when defaultProjectId and defaultServiceId are provided', () => {
    const multiProjects: UptimeProject[] = [
      ...mockProjects,
      {
        id: 2,
        name: 'Payments',
        slug: 'payments',
        description: null,
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-11-01T00:00:00.000Z',
        services: [
          {
            id: 20,
            projectId: 2,
            name: 'Checkout',
            description: null,
            createdAt: '2026-11-01T00:00:00.000Z',
            updatedAt: '2026-11-01T00:00:00.000Z',
          },
          {
            id: 21,
            projectId: 2,
            name: 'Billing',
            description: null,
            createdAt: '2026-11-01T00:00:00.000Z',
            updatedAt: '2026-11-01T00:00:00.000Z',
          },
        ],
      },
    ]

    render(
      <MonitorModal
        open={true}
        onOpenChange={vi.fn()}
        projects={multiProjects}
        defaultProjectId={2}
        defaultServiceId={21}
      />,
    )

    expect((screen.getByLabelText(/^Project$/i) as HTMLSelectElement).value).toBe('2')
    expect((screen.getByLabelText(/^Service$/i) as HTMLSelectElement).value).toBe('21')
  })
})
