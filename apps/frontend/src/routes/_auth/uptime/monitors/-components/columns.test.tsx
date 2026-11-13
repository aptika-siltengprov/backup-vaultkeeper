import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useReactTable, getCoreRowModel, flexRender } from '@tanstack/react-table'
import type { UptimeMonitor } from '@/types/uptime'
import { getColumns } from './columns'
import { MonitorCard } from './monitor-card'
vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return {
    ...actual,
    Link: ({
      children,
      to,
      params,
      className,
    }: {
      children: React.ReactNode
      to?: string
      params?: unknown
      className?: string
    }) => (
      <a href={to} className={className} data-params={JSON.stringify(params)}>
        {children}
      </a>
    ),
  }
})

const mockMonitor: UptimeMonitor = {
  id: 1,
  projectId: 10,
  projectName: 'Payment Gateway',
  serviceId: 20,
  serviceName: 'Checkout API',
  name: 'Stripe Webhook Listener',
  type: 'http',
  state: 'UP',
  intervalSeconds: 60,
  timeoutSeconds: 10,
  consecutiveFailures: 0,
  isPaused: false,
  isCritical: true,
  environment: 'production',
  tags: ['billing', 'payment-v2'],
  responseTimeMs: 145,
  lastCheckAt: new Date(Date.now() - 1000 * 60 * 2).toISOString(),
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
  authConfig: null,
  expectedStatusCode: 200,
  responseBodyPattern: null,
  assertions: [],
  uptimePct24h: 99.8,
}

const mockPausedMonitor: UptimeMonitor = {
  ...mockMonitor,
  id: 2,
  name: 'Internal DNS Probe',
  type: 'dns',
  state: 'PAUSED',
  isPaused: true,
  isCritical: false,
  environment: 'staging',
  tags: ['dns'],
  responseTimeMs: null,
  lastCheckAt: null,
}

function TableTestWrapper({
  data,
  onEdit = vi.fn(),
  onDelete = vi.fn(),
  onTogglePause = vi.fn(),
}: {
  data: UptimeMonitor[]
  onEdit?: (m: UptimeMonitor) => void
  onDelete?: (m: UptimeMonitor) => void
  onTogglePause?: (m: UptimeMonitor) => void
}) {
  const columns = getColumns({ onEdit, onDelete, onTogglePause })
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <table>
      <thead>
        {table.getHeaderGroups().map((headerGroup) => (
          <tr key={headerGroup.id}>
            {headerGroup.headers.map((header) => (
              <th key={header.id}>
                {header.isPlaceholder
                  ? null
                  : flexRender(header.column.columnDef.header, header.getContext())}
              </th>
            ))}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map((row) => (
          <tr key={row.id}>
            {row.getVisibleCells().map((cell) => (
              <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

describe('Monitor Table Columns (Seam 3)', () => {
  it('renders monitor fields in table cells', () => {
    render(<TableTestWrapper data={[mockMonitor]} />)

    expect(screen.getByText('Stripe Webhook Listener')).toBeInTheDocument()
    expect(screen.getByText('UP')).toBeInTheDocument()
    expect(screen.getByText('Payment Gateway / Checkout API')).toBeInTheDocument()
    expect(screen.getByText('production')).toBeInTheDocument()
    expect(screen.getByText('billing')).toBeInTheDocument()
    expect(screen.getByText('payment-v2')).toBeInTheDocument()
    expect(screen.getByText(/145\s*ms/i)).toBeInTheDocument()
    expect(screen.getByText(/^Critical$/i)).toBeInTheDocument()
    expect(screen.getByText('99.8%')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Stripe Webhook Listener' })
    expect(link).toBeInTheDocument()
    expect(link).toHaveAttribute('href', '/uptime/monitors/$monitorId')
  })

  it('renders paused monitor state and action correctly', async () => {
    const onTogglePause = vi.fn()
    render(<TableTestWrapper data={[mockPausedMonitor]} onTogglePause={onTogglePause} />)

    expect(screen.getByText('PAUSED')).toBeInTheDocument()
    expect(screen.getByText('staging')).toBeInTheDocument()
    expect(screen.getByText('dns')).toBeInTheDocument()
    expect(screen.queryByText(/^Critical$/i)).not.toBeInTheDocument()

    const trigger = screen.getByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(trigger)

    const resumeItem = await screen.findByRole('menuitem', { name: /resume/i })
    fireEvent.click(resumeItem)
    expect(onTogglePause).toHaveBeenCalledWith(mockPausedMonitor)
  })

  it('triggers onEdit and onDelete handlers from row actions', async () => {
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    render(<TableTestWrapper data={[mockMonitor]} onEdit={onEdit} onDelete={onDelete} />)

    const trigger = screen.getByRole('button', { name: /open menu/i })
    fireEvent.pointerDown(trigger)

    const editItem = await screen.findByRole('menuitem', { name: /edit/i })
    fireEvent.click(editItem)
    expect(onEdit).toHaveBeenCalledWith(mockMonitor)

    fireEvent.pointerDown(trigger)
    const deleteItem = await screen.findByRole('menuitem', { name: /delete/i })
    fireEvent.click(deleteItem)
    expect(onDelete).toHaveBeenCalledWith(mockMonitor)
  })
})

describe('MonitorCard (Seam 3)', () => {
  it('renders monitor card with details and triggers selection and actions', () => {
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    const onTogglePause = vi.fn()
    const onSelect = vi.fn()

    render(
      <MonitorCard
        monitor={mockMonitor}
        isSelected={false}
        onSelect={onSelect}
        onEdit={onEdit}
        onDelete={onDelete}
        onTogglePause={onTogglePause}
      />,
    )

    expect(screen.getByText('Stripe Webhook Listener')).toBeInTheDocument()
    expect(screen.getByText('UP')).toBeInTheDocument()
    expect(screen.getByText(/^Critical$/i)).toBeInTheDocument()
    expect(screen.getByText('production')).toBeInTheDocument()
    expect(screen.getByText(/145\s*ms/i)).toBeInTheDocument()

    const checkbox = screen.getByRole('checkbox', { name: /select stripe webhook listener/i })
    fireEvent.click(checkbox)
    expect(onSelect).toHaveBeenCalledWith(mockMonitor, true)
  })
})
