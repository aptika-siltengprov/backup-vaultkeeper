import { ThemeProvider } from '@/components/theme-provider'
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
import { Route as authLayoutRoute, RootLayout } from '../_auth'
import { Route as designSystemRouteConfig } from './design-system'

const mockGetSession = vi.fn()

vi.mock(
  import('@/lib/auth-client'),
  () =>
    ({
      authClient: {
        getSession: (...args: unknown[]) => mockGetSession(...args),
        signOut: vi.fn(),
      },
      useSession: () => ({
        data: {
          session: { id: 'sess-1' },
          user: { name: 'Operator', email: 'op@mail.local' },
        },
        isPending: false,
      }),
    }) as unknown as Partial<typeof import('@/lib/auth-client')>,
)

vi.mock('@/services/fetch-projects', () => ({
  fetchProjects: vi.fn().mockResolvedValue([]),
}))

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    promise: vi.fn(),
  },
  Toaster: () => null,
}))

function renderDesignSystemApp(initialRoute = '/design-system') {
  const rootRoute = createRootRoute({ component: Outlet })

  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    component: RootLayout,
  })

  const designSystemRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/design-system',
    component: designSystemRouteConfig.options.component,
    staticData: designSystemRouteConfig.options.staticData,
  })

  const routeTree = rootRoute.addChildren([authRoute.addChildren([designSystemRoute])])
  const history = createMemoryHistory({ initialEntries: [initialRoute] })
  const router = createRouter({ routeTree, history })

  return render(
    <ThemeProvider defaultTheme="light">
      <RouterProvider router={router} />
    </ThemeProvider>,
  )
}

describe('Design System Page & Sidebar Navigation', { timeout: 15000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSession.mockResolvedValue({
      data: {
        session: { id: 'sess-1' },
        user: { name: 'Operator', email: 'op@mail.local' },
      },
    })
  })

  it('renders Development group with Design System menu link on sidebar', async () => {
    renderDesignSystemApp()

    expect(await screen.findByText('Development')).toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: /design system/i })
    expect(links.length).toBeGreaterThanOrEqual(1)
    expect(links[0]).toHaveAttribute('href', '/design-system')
  })

  it('renders the design system page header, theme controls and stat counters', async () => {
    renderDesignSystemApp()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Design System' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText(/centralized visual catalog of ui components/i).length,
    ).toBeGreaterThanOrEqual(1)

    // Theme buttons
    expect(screen.getByRole('button', { name: /light mode/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /dark mode/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /system theme/i })).toBeInTheDocument()

    // Metric summaries
    expect(screen.getByText('11 Categories')).toBeInTheDocument()
    expect(screen.getByText('0.625rem (10px)')).toBeInTheDocument()
    expect(screen.getAllByText('Figtree Variable').length).toBeGreaterThanOrEqual(1)
  })

  it('renders all foundation sections: colors, spacing, borders, shadows, typography, and icons', async () => {
    renderDesignSystemApp()

    expect(
      await screen.findByRole('heading', { level: 3, name: 'Colors & Semantic Tokens' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Spacing Scale' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Borders & Radii' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 3, name: 'Shadows & Elevation' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Typography' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Icons' })).toBeInTheDocument()
  })

  it('renders component sections: buttons, badges, forms, cards, tables, overlays, feedback, navigation', async () => {
    renderDesignSystemApp()

    expect(await screen.findByRole('heading', { level: 3, name: 'Buttons' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 3, name: 'Badges & Indicators' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Forms & Inputs' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Cards' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 3, name: 'Tables & Data Display' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 3, name: 'Dialogs, Drawers & Overlays' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 3, name: 'Alerts, Loading & Feedback' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 3, name: 'Tabs, Navigation & Media' }),
    ).toBeInTheDocument()
  })

  it('supports interactive button counter and async simulation', async () => {
    renderDesignSystemApp()

    const counterBtn = await screen.findByRole('button', { name: /clickable \(clicked: 0\)/i })
    fireEvent.click(counterBtn)
    expect(screen.getByRole('button', { name: /clickable \(clicked: 1\)/i })).toBeInTheDocument()

    const asyncBtn = screen.getByRole('button', { name: /simulate async action/i })
    fireEvent.click(asyncBtn)
    expect(screen.getByText(/saving\.\.\./i)).toBeInTheDocument()
  })

  it('supports interactive form validation error toggle', async () => {
    renderDesignSystemApp()

    const toggleBtn = await screen.findByRole('button', {
      name: /toggle validation errors: clear/i,
    })
    fireEvent.click(toggleBtn)

    expect(screen.getByText(/app name must be between 3 and 50 characters/i)).toBeInTheDocument()
    expect(screen.getByText(/invalid email address format/i)).toBeInTheDocument()
  })

  it('triggers sonner toast notifications when clicking toast demo buttons', async () => {
    const { toast } = await import('sonner')
    renderDesignSystemApp()

    const successToastBtn = await screen.findByRole('button', { name: /success toast/i })
    fireEvent.click(successToastBtn)
    expect(toast.success).toHaveBeenCalledWith(
      'Backup completed successfully',
      expect.objectContaining({
        description: expect.stringContaining('AWS S3'),
      }),
    )

    const errorToastBtn = screen.getByRole('button', { name: /error toast/i })
    fireEvent.click(errorToastBtn)
    expect(toast.error).toHaveBeenCalledWith(
      'Connection timeout to storage target',
      expect.any(Object),
    )
  })

  it('allows opening quick jump popover and filtering sections in catalog index', async () => {
    renderDesignSystemApp()

    const quickJumpBtn = await screen.findByRole('button', { name: /quick jump to section/i })
    expect(quickJumpBtn).toBeInTheDocument()
    fireEvent.click(quickJumpBtn)

    const searchInput = await screen.findByPlaceholderText('Filter sections...')
    fireEvent.change(searchInput, { target: { value: 'buttons' } })

    expect(screen.getByRole('button', { name: /buttons/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /spacing scale/i })).not.toBeInTheDocument()
  })

  it('opens and closes ConfirmDialog', async () => {
    renderDesignSystemApp()

    const openBtn = await screen.findByRole('button', {
      name: /open confirmdialog \(destructive\)/i,
    })
    fireEvent.click(openBtn)

    expect(screen.getByRole('heading', { name: 'Delete Storage Target' })).toBeInTheDocument()

    const cancelBtn = screen.getByRole('button', { name: 'Keep Target' })
    fireEvent.click(cancelBtn)

    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: 'Delete Storage Target' }),
      ).not.toBeInTheDocument()
    })
  })

  it('opens Sheet drawer from different directions', async () => {
    renderDesignSystemApp()

    const drawerRightBtn = await screen.findByRole('button', { name: 'Drawer (right)' })
    fireEvent.click(drawerRightBtn)

    expect(screen.getByText('Slide-out Drawer (right)')).toBeInTheDocument()

    const closeBtn = screen.getByRole('button', { name: 'Close Drawer' })
    fireEvent.click(closeBtn)

    await waitFor(() => {
      expect(screen.queryByText('Slide-out Drawer (right)')).not.toBeInTheDocument()
    })
  })
})
