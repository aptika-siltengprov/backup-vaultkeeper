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

describe('MonitorModal (Edit & Variants)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockInvalidate.mockClear()
  })

  it('calls updateUptimeMonitor on successful edit', async () => {
    const onOpenChange = vi.fn()
    const onSuccess = vi.fn()

    const updateSpy = vi.spyOn(monitorApiModule, 'updateUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: { ...mockExistingMonitor, name: 'Updated Monitor' },
    } as any)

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
    const updateSpy = vi.spyOn(monitorApiModule, 'updateUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: mockExistingMonitor,
    } as any)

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
    const createSpy = vi.spyOn(monitorApiModule, 'createUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: mockExistingMonitor,
    } as any)

    render(<MonitorModal open={true} onOpenChange={vi.fn()} projects={mockProjects} />)

    fireEvent.change(screen.getByLabelText(/^Project$/i), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText(/^Service$/i), { target: { value: '10' } })
    fireEvent.change(screen.getByLabelText(/^Name$/i), {
      target: { value: 'Custom Interval Monitor' },
    })
    fireEvent.change(screen.getByLabelText(/Target URL/i), {
      target: { value: 'https://example.com/status' },
    })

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
    const updateSpy = vi.spyOn(monitorApiModule, 'updateUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: mockExistingMonitor,
    } as any)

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
    const updateSpy = vi.spyOn(monitorApiModule, 'updateUptimeMonitor').mockResolvedValueOnce({
      success: true,
      data: mockExistingMonitor,
    } as any)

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

    const advancedTrigger = screen.getByRole('button', { name: /Advanced Settings/i })
    fireEvent.click(advancedTrigger)

    expect(screen.getByText(/Assertion 1/i)).toBeInTheDocument()
    expect(screen.getByText(/Assertion 2/i)).toBeInTheDocument()

    expect(screen.getByDisplayValue('201')).toBeInTheDocument()

    expect(screen.getByDisplayValue('x-api-version')).toBeInTheDocument()
    expect(screen.getByDisplayValue('v2')).toBeInTheDocument()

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
