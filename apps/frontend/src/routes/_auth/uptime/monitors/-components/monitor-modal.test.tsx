import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MonitorModal } from './monitor-modal'
import * as createMonitorModule from '@/services/create-uptime-monitor'
import * as updateMonitorModule from '@/services/update-uptime-monitor'
import type { UptimeMonitor, UptimeProject } from '@/types/uptime'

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

describe('MonitorModal (Seam 2)', () => {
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

    // Advanced settings button exists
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

    // Expand advanced settings
    const advancedTrigger = screen.getByRole('button', { name: /Advanced Settings/i })
    fireEvent.click(advancedTrigger)

    // Check placeholder or hint for auth
    expect(screen.getByText(/Leave blank to keep existing secret/i)).toBeInTheDocument()
  })

  it('allows adding and removing assertions in advanced settings', async () => {
    render(<MonitorModal open={true} onOpenChange={vi.fn()} projects={mockProjects} />)

    // Open advanced settings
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

    const createSpy = vi.spyOn(createMonitorModule, 'createUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: mockExistingMonitor,
    })

    render(
      <MonitorModal
        open={true}
        onOpenChange={onOpenChange}
        projects={mockProjects}
        onSuccess={onSuccess}
      />,
    )

    // Fill in required fields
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

  it('calls updateUptimeMonitor on successful edit', async () => {
    const onOpenChange = vi.fn()
    const onSuccess = vi.fn()

    const updateSpy = vi.spyOn(updateMonitorModule, 'updateUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: { ...mockExistingMonitor, name: 'Updated Monitor' },
    })

    render(
      <MonitorModal
        open={true}
        onOpenChange={onOpenChange}
        projects={mockProjects}
        monitor={mockExistingMonitor}
        onSuccess={onSuccess}
      />,
    )

    const nameInput = screen.getByLabelText(/^Name$/i)
    fireEvent.change(nameInput, { target: { value: 'Updated Monitor' } })

    const submitBtn = screen.getByRole('button', { name: 'Save Changes' })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        42,
        expect.objectContaining({
          name: 'Updated Monitor',
        }),
      )
      expect(mockInvalidate).toHaveBeenCalled()
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  it('preserves masked auth secret on update when not rotated', async () => {
    const onOpenChange = vi.fn()
    const updateSpy = vi.spyOn(updateMonitorModule, 'updateUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: mockExistingMonitor,
    })

    const authenticatedMonitor: UptimeMonitor = {
      ...mockExistingMonitor,
      authType: 'bearer',
      authConfig: { token: '••••••••' },
    }

    render(
      <MonitorModal
        open={true}
        onOpenChange={onOpenChange}
        projects={mockProjects}
        monitor={authenticatedMonitor}
      />,
    )

    const submitBtn = screen.getByRole('button', { name: 'Save Changes' })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        42,
        expect.objectContaining({
          auth_type: 'bearer',
          auth_config: { token: '••••••••' },
        }),
      )
    })
  })

  it('supports custom interval selection and inputs', async () => {
    const createSpy = vi.spyOn(createMonitorModule, 'createUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: mockExistingMonitor,
    })

    render(<MonitorModal open={true} onOpenChange={vi.fn()} projects={mockProjects} />)

    fireEvent.change(screen.getByLabelText(/^Project$/i), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText(/^Service$/i), { target: { value: '10' } })
    fireEvent.change(screen.getByLabelText(/^Name$/i), {
      target: { value: 'Custom Interval Monitor' },
    })
    fireEvent.change(screen.getByLabelText(/Target URL/i), {
      target: { value: 'https://example.com/status' },
    })

    // Select custom interval
    const intervalSelect = screen.getByLabelText(/^Interval$/i)
    fireEvent.change(intervalSelect, { target: { value: 'custom' } })

    const customInput = screen.getByPlaceholderText(/Seconds \(min 30\)/i)
    expect(customInput).toBeInTheDocument()
    fireEvent.change(customInput, { target: { value: '150' } })

    const submitBtn = screen.getByRole('button', { name: 'Create Monitor' })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          interval_seconds: 150,
        }),
      )
    })
  })

  it('populates DNS and SSL configurations correctly in edit mode', async () => {
    const updateSpy = vi.spyOn(updateMonitorModule, 'updateUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: mockExistingMonitor,
    })

    const dnsMonitor: UptimeMonitor = {
      ...mockExistingMonitor,
      type: 'dns',
      targetHost: 'api.example.com',
      dnsRecordType: 'CNAME',
      dnsExpectedValue: 'cname.provider.net',
    }

    render(
      <MonitorModal
        open={true}
        onOpenChange={vi.fn()}
        projects={mockProjects}
        monitor={dnsMonitor}
      />,
    )

    expect(screen.getByLabelText(/Record Type/i)).toHaveValue('CNAME')
    expect(screen.getByLabelText(/Expected Value/i)).toHaveValue('cname.provider.net')

    const submitBtn = screen.getByRole('button', { name: 'Save Changes' })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        42,
        expect.objectContaining({
          dns_record_type: 'CNAME',
          dns_expected_value: 'cname.provider.net',
        }),
      )
    })
  })

  it('hydrates and preserves existing assertions in edit mode', async () => {
    const updateSpy = vi.spyOn(updateMonitorModule, 'updateUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: mockExistingMonitor,
    })

    const monitorWithAssertions: UptimeMonitor = {
      ...mockExistingMonitor,
      assertions: [
        {
          type: 'status_code',
          value: '201',
        },
        {
          type: 'header',
          key: 'x-api-version',
          value: 'v2',
          operator: 'equals',
        },
      ],
    }

    render(
      <MonitorModal
        open={true}
        onOpenChange={vi.fn()}
        projects={mockProjects}
        monitor={monitorWithAssertions}
      />,
    )

    // Open advanced settings
    const advancedTrigger = screen.getByRole('button', { name: /Advanced Settings/i })
    fireEvent.click(advancedTrigger)

    // Assertions are hydrated
    expect(screen.getByText(/Assertion 1/i)).toBeInTheDocument()
    expect(screen.getByText(/Assertion 2/i)).toBeInTheDocument()

    // Status code input has value 201
    expect(screen.getByDisplayValue('201')).toBeInTheDocument()

    // Header inputs have key x-api-version and value v2
    expect(screen.getByDisplayValue('x-api-version')).toBeInTheDocument()
    expect(screen.getByDisplayValue('v2')).toBeInTheDocument()

    // Submit the form
    const submitBtn = screen.getByRole('button', { name: 'Save Changes' })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        mockExistingMonitor.id,
        expect.objectContaining({
          assertions: [
            { type: 'status_code', value: '201' },
            { type: 'header', key: 'x-api-version', value: 'v2', operator: 'equals' },
          ],
        }),
      )
    })
  })
})
