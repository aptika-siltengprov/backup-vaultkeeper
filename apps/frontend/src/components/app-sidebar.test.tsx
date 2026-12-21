import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AppSidebar } from './app-sidebar'
import { SidebarProvider } from './ui/sidebar'
import { TooltipProvider } from './ui/tooltip'
import {
  createRootRoute,
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from '@tanstack/react-router'

const { fetchProjectHubSummariesMock } = vi.hoisted(() => ({
  fetchProjectHubSummariesMock: vi.fn(),
}))

vi.mock('@/features/project-hub', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/project-hub')>()
  return {
    ...actual,
    fetchProjectHubSummaries: fetchProjectHubSummariesMock,
  }
})

vi.mock(
  import('@/lib/auth-client'),
  () =>
    ({
      authClient: {
        getSession: () =>
          Promise.resolve({ data: { user: { name: 'Admin', email: 'admin@example.com' } } }),
      },
      useSession: () => ({
        data: { user: { name: 'Admin', email: 'admin@example.com' } },
      }),
    }) as unknown as Partial<typeof import('@/lib/auth-client')>,
)

function renderSidebar() {
  const rootRoute = createRootRoute({
    component: () => (
      <TooltipProvider>
        <SidebarProvider>
          <AppSidebar />
        </SidebarProvider>
      </TooltipProvider>
    ),
  })
  const history = createMemoryHistory({ initialEntries: ['/'] })
  const router = createRouter({ routeTree: rootRoute, history })
  return render(<RouterProvider router={router} />)
}

describe('AppSidebar', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    fetchProjectHubSummariesMock.mockResolvedValue([
      {
        id: 1,
        name: 'Pinned Second',
        key: 'PIN2',
        description: null,
        logoUrl: null,
        tags: [],
        updatedAt: '2026-11-17T00:00:00.000Z',
        pinned: true,
        pinnedAt: '2026-11-17T02:00:00.000Z',
        tasks: { activeCount: 0, overdueCount: 0, inProgressCount: 0, nextMilestone: null },
        backup: {
          configured: false,
          lastJobStatus: null,
          lastJobAt: null,
          nextScheduleRun: null,
          defaultStorageTargetName: null,
        },
        uptime: {
          configured: false,
          health: 'unknown',
          monitorsUp: 0,
          monitorsTotal: 0,
          openIncidents: 0,
        },
        dependencies: {
          configured: false,
          target_count: 0,
          outdated_major: 0,
          outdated_minor: 0,
          outdated_patch: 0,
          vuln_critical: 0,
          vuln_high: 0,
          vuln_medium: 0,
          vuln_low: 0,
          last_scan_status: null,
          last_scan_at: null,
        },
      },
      {
        id: 2,
        name: 'Pinned First',
        key: 'PIN1',
        description: null,
        logoUrl: null,
        tags: [],
        updatedAt: '2026-11-17T00:00:00.000Z',
        pinned: true,
        pinnedAt: '2026-11-17T01:00:00.000Z',
        tasks: { activeCount: 0, overdueCount: 0, inProgressCount: 0, nextMilestone: null },
        backup: {
          configured: false,
          lastJobStatus: null,
          lastJobAt: null,
          nextScheduleRun: null,
          defaultStorageTargetName: null,
        },
        uptime: {
          configured: false,
          health: 'unknown',
          monitorsUp: 0,
          monitorsTotal: 0,
          openIncidents: 0,
        },
        dependencies: {
          configured: false,
          target_count: 0,
          outdated_major: 0,
          outdated_minor: 0,
          outdated_patch: 0,
          vuln_critical: 0,
          vuln_high: 0,
          vuln_medium: 0,
          vuln_low: 0,
          last_scan_status: null,
          last_scan_at: null,
        },
      },
      {
        id: 3,
        name: 'Unpinned Project',
        key: 'UNP',
        description: null,
        logoUrl: null,
        tags: [],
        updatedAt: '2026-11-17T00:00:00.000Z',
        pinned: false,
        pinnedAt: null,
        tasks: { activeCount: 0, overdueCount: 0, inProgressCount: 0, nextMilestone: null },
        backup: {
          configured: false,
          lastJobStatus: null,
          lastJobAt: null,
          nextScheduleRun: null,
          defaultStorageTargetName: null,
        },
        uptime: {
          configured: false,
          health: 'unknown',
          monitorsUp: 0,
          monitorsTotal: 0,
          openIncidents: 0,
        },
        dependencies: {
          configured: false,
          target_count: 0,
          outdated_major: 0,
          outdated_minor: 0,
          outdated_patch: 0,
          vuln_critical: 0,
          vuln_high: 0,
          vuln_medium: 0,
          vuln_low: 0,
          last_scan_status: null,
          last_scan_at: null,
        },
      },
    ])
  })

  it('renders Projects group with All Projects, pinned projects in pin-time order, and removes legacy project links', async () => {
    renderSidebar()

    expect(await screen.findByText('Projects')).toBeInTheDocument()
    const allProjectsLink = screen.getByRole('link', { name: /all projects/i })
    expect(allProjectsLink).toHaveAttribute('href', '/projects')
    expect(screen.getByRole('link', { name: /dependencies/i })).toHaveAttribute(
      'href',
      '/dependencies',
    )

    // Pinned projects appear in pin-time order; unpinned projects are not in sidebar
    const pinnedFirst = await screen.findByRole('link', { name: /pinned first/i })
    const pinnedSecond = await screen.findByRole('link', { name: /pinned second/i })
    expect(pinnedFirst).toHaveAttribute('href', '/projects/2')
    expect(pinnedSecond).toHaveAttribute('href', '/projects/1')
    expect(
      Boolean(pinnedFirst.compareDocumentPosition(pinnedSecond) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true)
    expect(screen.queryByRole('link', { name: /unpinned project/i })).not.toBeInTheDocument()

    // Legacy per-domain Projects links removed
    const allLinks = screen.getAllByRole('link').map((el) => el.getAttribute('href'))
    expect(allLinks).not.toContain('/backups/projects')
    expect(allLinks).not.toContain('/uptime/projects')

    // Other nav items unchanged
    expect(screen.getByRole('link', { name: /backup keys/i })).toHaveAttribute(
      'href',
      '/backup-keys',
    )
    expect(screen.getByRole('link', { name: /storage targets/i })).toHaveAttribute(
      'href',
      '/storage-targets',
    )
    expect(screen.getByRole('link', { name: /overview/i })).toHaveAttribute('href', '/uptime')
    expect(screen.getByRole('link', { name: /monitors/i })).toHaveAttribute(
      'href',
      '/uptime/monitors',
    )
    expect(screen.getByRole('link', { name: /incidents/i })).toHaveAttribute(
      'href',
      '/uptime/incidents',
    )
    expect(screen.getByRole('link', { name: /my focus/i })).toHaveAttribute('href', '/my-focus')
    expect(screen.getByRole('link', { name: /all tasks/i })).toHaveAttribute('href', '/tasks')
    expect(screen.getByRole('link', { name: /calendar/i })).toHaveAttribute('href', '/calendar')
    expect(screen.getByRole('link', { name: /archived/i })).toHaveAttribute('href', '/archived')
  })

  it('opens New Project modal from Projects group header button', async () => {
    renderSidebar()

    const newBtn = await screen.findByRole('button', { name: /\+ new project/i })
    fireEvent.click(newBtn)

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('refreshes pinned projects when project-hub:changed event fires', async () => {
    renderSidebar()
    expect(await screen.findByRole('link', { name: /pinned first/i })).toBeInTheDocument()

    fetchProjectHubSummariesMock.mockResolvedValueOnce([])
    const { notifyProjectHubChanged } = await import('@/features/project-hub')
    act(() => {
      notifyProjectHubChanged()
    })

    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /pinned first/i })).not.toBeInTheDocument()
    })
  })

  it('opens a hover popover submenu with tab shortcuts for pinned projects', async () => {
    renderSidebar()

    const pinnedFirst = await screen.findByRole('link', { name: /pinned first/i })
    fireEvent.mouseEnter(pinnedFirst)

    const popover = await screen.findByRole('dialog')
    expect(within(popover).getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'href',
      '/projects/2?tab=overview',
    )
    expect(within(popover).getByRole('link', { name: 'Tasks' })).toHaveAttribute(
      'href',
      '/projects/2?tab=tasks',
    )
    expect(within(popover).getByRole('link', { name: 'Backups' })).toHaveAttribute(
      'href',
      '/projects/2?tab=backups',
    )
    expect(within(popover).getByRole('link', { name: 'Uptime' })).toHaveAttribute(
      'href',
      '/projects/2?tab=uptime',
    )
  })
})
