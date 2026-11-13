import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as addNoteModule from '@/features/uptime/api/uptime-incidents-api.js'
import * as resolveIncidentModule from '@/features/uptime/api/uptime-incidents-api.js'
import type { Incident } from '@/types/uptime'
import { Route as incidentDetailRouteConfig } from './$incidentId'
import { PageHeaderProvider } from '@/components/shared/page-header-provider'
import { NavbarPageInfo, NavbarPageAction } from '../../../_auth'
const mockIncident = {
  id: 42,
  monitor_id: 10,
  monitor_name: 'Primary API Gateway',
  project_id: 1,
  project_name: 'Production',
  service_id: 2,
  service_name: 'Backend API',
  title: 'Database connection pool exhausted',
  severity: 'down',
  status: 'open',
  source: 'auto',
  started_at: '2026-11-12T10:00:00.000Z',
  resolved_at: null,
  duration_seconds: null,
  events: [
    {
      id: 101,
      incident_id: 42,
      event_type: 'detected',
      message: 'Probe failed 2 consecutive checks with HTTP 500',
      created_at: '2026-11-12T10:00:00.000Z',
    },
    {
      id: 102,
      incident_id: 42,
      event_type: 'opened',
      message: 'Incident automatically opened for Primary API Gateway',
      created_at: '2026-11-12T10:00:05.000Z',
    },
    {
      id: 103,
      incident_id: 42,
      event_type: 'note',
      message: 'Operator investigating connection pool leak in db pool manager',
      created_at: '2026-11-12T10:05:00.000Z',
    },
  ],
}

function renderIncidentDetailRoute(options?: {
  incident?: typeof mockIncident
  shouldFail?: boolean
}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : (input as Request).url

    if (url.includes('/api/uptime/incidents/42')) {
      if (options?.shouldFail) {
        return Promise.resolve({ ok: false, status: 500 } as Response)
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(options?.incident ?? mockIncident),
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

  const detailRoute = createRoute({
    getParentRoute: () => incidentsRoute,
    path: '/$incidentId',
    loader: incidentDetailRouteConfig.options.loader as never,
    component: incidentDetailRouteConfig.options.component as never,
    errorComponent: incidentDetailRouteConfig.options.errorComponent as never,
  })

  const routeTree = rootRoute.addChildren([
    authRoute.addChildren([
      uptimeRoute.addChildren([incidentsRoute.addChildren([detailRoute as never])]),
    ]),
  ])
  const history = createMemoryHistory({ initialEntries: ['/_auth/uptime/incidents/42'] })
  const router = createRouter({ routeTree, history })

  return render(<RouterProvider router={router} />)
}

describe('Incident Detail Route (/uptime/incidents/$incidentId)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders incident summary and affected monitor link', async () => {
    renderIncidentDetailRoute()

    await waitFor(() => {
      expect(screen.getByText('Database connection pool exhausted')).toBeInTheDocument()
    })

    expect(screen.getByText('Primary API Gateway')).toBeInTheDocument()
    expect(screen.getAllByText('open')[0]).toBeInTheDocument()
    expect(screen.getAllByText('down')[0]).toBeInTheDocument()
    expect(screen.getAllByText(/ongoing/i).length).toBeGreaterThan(0)
  })

  it('renders chronological timeline of events', async () => {
    renderIncidentDetailRoute()

    await waitFor(() => {
      expect(screen.getByText('Database connection pool exhausted')).toBeInTheDocument()
    })

    expect(screen.getByText('Probe failed 2 consecutive checks with HTTP 500')).toBeInTheDocument()
    expect(
      screen.getByText('Incident automatically opened for Primary API Gateway'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Operator investigating connection pool leak in db pool manager'),
    ).toBeInTheDocument()
  })

  it('allows operators to post a new timeline note', async () => {
    const addNoteSpy = vi.spyOn(addNoteModule, 'addUptimeIncidentNote').mockResolvedValueOnce({
      success: true,
      data: { message: 'Note added' },
    })

    renderIncidentDetailRoute()

    await waitFor(() => {
      expect(screen.getByText('Database connection pool exhausted')).toBeInTheDocument()
    })

    const noteInput = screen.getByPlaceholderText(/post an operational update or note/i)
    fireEvent.change(noteInput, { target: { value: 'Restarted postgres pods, monitoring.' } })

    const postButton = screen.getByRole('button', { name: /post note|add note/i })
    fireEvent.click(postButton)

    await waitFor(() => {
      expect(addNoteSpy).toHaveBeenCalledWith(42, 'Restarted postgres pods, monitoring.')
    })
  })

  it('allows operators to resolve an open incident', async () => {
    const resolveSpy = vi
      .spyOn(resolveIncidentModule, 'resolveUptimeIncident')
      .mockResolvedValueOnce({
        success: true,
        data: {
          ...mockIncident,
          status: 'resolved',
          resolved_at: '2026-11-12T10:15:00.000Z',
          duration_seconds: 900,
        } as unknown as Incident,
      })

    renderIncidentDetailRoute()

    await waitFor(() => {
      expect(screen.getByText('Database connection pool exhausted')).toBeInTheDocument()
    })

    const resolveButton = screen.getByRole('button', { name: /resolve incident/i })
    fireEvent.click(resolveButton)

    await waitFor(() => {
      expect(screen.getByText(/confirm resolution/i)).toBeInTheDocument()
    })

    const confirmResolveButton = screen.getByRole('button', {
      name: /confirm resolve|mark resolved/i,
    })
    fireEvent.click(confirmResolveButton)

    await waitFor(() => {
      expect(resolveSpy).toHaveBeenCalledWith(42)
    })
  })

  it('renders error state on fetch failure', async () => {
    renderIncidentDetailRoute({ shouldFail: true })

    await waitFor(() => {
      expect(screen.getByText(/failed to load incident details/i)).toBeInTheDocument()
    })
  })
})
