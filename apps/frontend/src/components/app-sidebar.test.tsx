import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AppSidebar } from './app-sidebar'
import { SidebarProvider } from './ui/sidebar'
import { TooltipProvider } from './ui/tooltip'
import {
  createRootRoute,
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from '@tanstack/react-router'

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

describe('AppSidebar', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders Uptime navigation group with links to Overview, Projects, Monitors, and Incidents', async () => {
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

    render(<RouterProvider router={router} />)

    expect(await screen.findByText('Backups')).toBeInTheDocument()
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
    expect(screen.getByText('Apps')).toBeInTheDocument()

    expect(screen.getByText('Uptime')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /overview/i })).toHaveAttribute('href', '/uptime')
    expect(screen.getByRole('link', { name: /projects/i })).toHaveAttribute(
      'href',
      '/uptime/projects',
    )
    expect(screen.getByRole('link', { name: /monitors/i })).toHaveAttribute(
      'href',
      '/uptime/monitors',
    )
    expect(screen.getByRole('link', { name: /incidents/i })).toHaveAttribute(
      'href',
      '/uptime/incidents',
    )
  })
})
