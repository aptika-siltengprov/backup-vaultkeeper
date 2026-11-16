import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as createIncidentModule from '@/features/uptime/api/uptime-incidents-api.js'
import { Route as incidentsIndexRouteConfig } from './index'
import { PageHeaderProvider } from '@/components/shared/page-header-provider'
import { NavbarPageInfo, NavbarPageAction } from '../../../_auth'
const mockIncidents = [
  {
    id: 1,
    monitor_id: 10,
    monitor_name: 'Primary API Gateway',
    project_id: 1,
    project_name: 'Production',
    service_id: 2,
    service_name: 'Backend API',
    title: 'HTTP 503 Outage',
    severity: 'down',
    status: 'open',
    source: 'auto',
    started_at: '2026-11-12T10:00:00.000Z',
    resolved_at: null,
    duration_seconds: null,
  },
  {
    id: 2,
    monitor_id: 11,
    monitor_name: 'Auth Service',
    project_id: 1,
    project_name: 'Production',
    service_id: 2,
    service_name: 'Backend API',
    title: 'Latency degraded > 1000ms',
    severity: 'degraded',
    status: 'resolved',
    source: 'auto',
    started_at: '2026-11-11T12:00:00.000Z',
    resolved_at: '2026-11-11T12:30:00.000Z',
    duration_seconds: 1800,
  },
  {
    id: 3,
    monitor_id: 20,
    monitor_name: 'Payment Webhook',
    project_id: 2,
    project_name: 'Staging',
    service_id: 5,
    service_name: 'Payment Tier',
    title: 'Manual Maintenance Test',
    severity: 'down',
    status: 'open',
    source: 'manual',
    started_at: '2026-11-12T11:00:00.000Z',
    resolved_at: null,
    duration_seconds: null,
  },
]

const mockProjects = [
  {
    id: 1,
    name: 'Production',
    slug: 'production',
    services: [{ id: 2, name: 'Backend API' }],
  },
  {
    id: 2,
    name: 'Staging',
    slug: 'staging',
    services: [{ id: 5, name: 'Payment Tier' }],
  },
]

const mockMonitors = [
  {
    id: 10,
    projectId: 1,
    serviceId: 2,
    name: 'Primary API Gateway',
    type: 'http',
    state: 'DOWN',
  },
  {
    id: 11,
    projectId: 1,
    serviceId: 2,
    name: 'Auth Service',
    type: 'http',
    state: 'UP',
  },
  {
    id: 20,
    projectId: 2,
    serviceId: 5,
    name: 'Payment Webhook',
    type: 'http',
    state: 'DOWN',
  },
]

function renderIncidentsRoute() {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : (input as Request).url

    if (url.includes('/api/uptime/incidents')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockIncidents),
      } as Response)
    }

    if (url.includes('/api/uptime/projects')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockProjects),
      } as Response)
    }

    if (url.includes('/api/uptime/monitors')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockMonitors),
      } as Response)
    }

    return Promise.reject(new Error(`Unhandled mock url: ${url}`))
  })

  const rootRoute = createRootRoute({
    component: () => (
      <div>
        <Outlet />
      </div>
    ),
  })

  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/_auth',
    component: () => (
      <PageHeaderProvider>
        <header>
          <NavbarPageInfo />
          <NavbarPageAction />
        </header>
        <Outlet />
      </PageHeaderProvider>
    ),
  })

  const uptimeRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/uptime',
    component: () => <Outlet />,
  })

  const incidentsRoute = createRoute({
    getParentRoute: () => uptimeRoute,
    path: '/incidents',
    component: () => <Outlet />,
  })

  const incidentsIndexRoute = createRoute({
    getParentRoute: () => incidentsRoute,
    path: '/',
    loader: incidentsIndexRouteConfig.options.loader as never,
    component: incidentsIndexRouteConfig.options.component as never,
    errorComponent: incidentsIndexRouteConfig.options.errorComponent as never,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([
      uptimeRoute.addChildren([incidentsRoute.addChildren([incidentsIndexRoute as never])]),
    ]),
  ])
  const history = createMemoryHistory({ initialEntries: ['/_auth/uptime/incidents'] })
  const router = createRouter({ routeTree, history })

  return render(<RouterProvider router={router} />)
}

describe('Incidents List Route (/uptime/incidents)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders incidents list with active and resolved incidents', async () => {
    renderIncidentsRoute()

    await waitFor(() => {
      expect(screen.getByText('HTTP 503 Outage')).toBeInTheDocument()
    })

    expect(screen.getByText('Latency degraded > 1000ms')).toBeInTheDocument()
    expect(screen.getByText('Manual Maintenance Test')).toBeInTheDocument()

    // Status badges
    expect(screen.getAllByText('open').length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('resolved').length).toBeGreaterThanOrEqual(1)
  })

  it('filters incidents by status', async () => {
    renderIncidentsRoute()

    await waitFor(() => {
      expect(screen.getByText('HTTP 503 Outage')).toBeInTheDocument()
    })

    // Filter to Active only
    const statusTrigger = screen.getByRole('combobox', { name: /^status$/i })
    fireEvent.click(statusTrigger)

    const activeOption = screen.getByRole('option', { name: /Active \/ Open/i })
    fireEvent.click(activeOption)

    expect(screen.getByText('HTTP 503 Outage')).toBeInTheDocument()
    expect(screen.getByText('Manual Maintenance Test')).toBeInTheDocument()
    expect(screen.queryByText('Latency degraded > 1000ms')).not.toBeInTheDocument()
  })

  it('filters incidents by project', async () => {
    renderIncidentsRoute()

    await waitFor(() => {
      expect(screen.getByText('HTTP 503 Outage')).toBeInTheDocument()
    })

    // Filter to Staging project only
    const projectTrigger = screen.getByRole('combobox', { name: /^project$/i })
    fireEvent.click(projectTrigger)

    const stagingOption = screen.getByRole('option', { name: 'Staging' })
    fireEvent.click(stagingOption)

    expect(screen.getByText('Manual Maintenance Test')).toBeInTheDocument()
    expect(screen.queryByText('HTTP 503 Outage')).not.toBeInTheDocument()
  })

  it('filters incidents by search term', async () => {
    renderIncidentsRoute()

    await waitFor(() => {
      expect(screen.getByText('HTTP 503 Outage')).toBeInTheDocument()
    })

    // Open search popover
    const searchTrigger = screen.getByRole('combobox', { name: /search incidents/i })
    fireEvent.click(searchTrigger)

    const searchInput = screen.getByPlaceholderText(/search incidents/i)
    fireEvent.change(searchInput, { target: { value: 'degraded' } })

    expect(screen.getByText('Latency degraded > 1000ms')).toBeInTheDocument()
    expect(screen.queryByText('HTTP 503 Outage')).not.toBeInTheDocument()
  })

  it('opens modal to manually trigger a new incident and submits', async () => {
    const createSpy = vi.spyOn(createIncidentModule, 'createUptimeIncident').mockResolvedValueOnce({
      success: true,
      data: {
        id: 99,
        monitorId: 10,
        title: 'Manual Drill',
        severity: 'down',
        status: 'open',
        source: 'manual',
        startedAt: '2026-11-12T12:00:00.000Z',
        acknowledgedAt: null,
        resolvedAt: null,
        durationSeconds: null,
        cause: 'Manual Drill',
      },
    })

    renderIncidentsRoute()

    await waitFor(() => {
      expect(screen.getByText('HTTP 503 Outage')).toBeInTheDocument()
    })

    // Open modal
    const openModalButton = screen.getByRole('button', { name: /open manual incident/i })
    fireEvent.click(openModalButton)

    await waitFor(() => {
      expect(screen.getByText(/open manual incident/i)).toBeInTheDocument()
    })

    // Fill form
    const dialog = screen.getByRole('dialog')
    const monitorSelect = within(dialog).getByLabelText('Monitor')
    fireEvent.change(monitorSelect, { target: { value: '10' } })
    const titleInput = within(dialog).getByLabelText(/title/i)
    fireEvent.change(titleInput, { target: { value: 'Manual Drill' } })

    const submitButton = within(dialog).getByRole('button', {
      name: /create incident|open incident/i,
    })
    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          monitorId: 10,
          title: 'Manual Drill',
        }),
      )
    })
  })
})
