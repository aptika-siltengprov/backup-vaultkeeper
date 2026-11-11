import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
  createRootRoute,
  createRoute,
} from '@tanstack/react-router'

const mockSignInEmail = vi.fn()
const mockSignInUsername = vi.fn()
const mockUseSession = vi.fn()
const mockFetchAuthMode = vi.fn()

vi.mock(
  import('@/lib/auth-client'),
  () =>
    ({
      useSession: () => mockUseSession(),
      authClient: {
        signIn: {
          email: (...args: unknown[]) => mockSignInEmail(...args),
          username: (...args: unknown[]) => mockSignInUsername(...args),
        },
      },
      fetchAuthMode: () => mockFetchAuthMode(),
      OWNER_EMAIL: 'owner@mail.local',
    }) as unknown as Partial<typeof import('@/lib/auth-client')>,
)

import { LoginPage } from './login'

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseSession.mockReturnValue({ data: null, isPending: false })
    mockFetchAuthMode.mockResolvedValue('password')
  })

  const renderPage = (initialRoute = '/login') => {
    const rootRoute = createRootRoute()

    const loginRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/login',
      component: LoginPage,
    })

    const indexRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/',
      component: () => null,
    })

    const routeTree = rootRoute.addChildren([loginRoute, indexRoute])

    const history = createMemoryHistory({
      initialEntries: [initialRoute],
    })

    const router = createRouter({
      routeTree,
      history,
    })

    return render(<RouterProvider router={router} />)
  }

  it('renders password field and no email field in password mode', async () => {
    renderPage()
    await waitFor(() => {
      expect(screen.getByLabelText('Password')).toBeInTheDocument()
    })
    expect(screen.queryByLabelText('Email or Username')).not.toBeInTheDocument()
  })

  it('renders email/username field in full mode', async () => {
    mockFetchAuthMode.mockResolvedValue('full')
    renderPage()
    await waitFor(() => {
      expect(screen.getByLabelText('Email or Username')).toBeInTheDocument()
    })
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
  })

  it('shows error message on failed sign-in in password mode', async () => {
    mockSignInEmail.mockResolvedValue({ error: { message: 'Invalid password' } })
    renderPage()
    await waitFor(() => {
      expect(screen.getByLabelText('Password')).toBeInTheDocument()
    })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-password' } })
    fireEvent.click(screen.getByText('Sign in'))
    await waitFor(() => {
      expect(screen.getByText('Invalid password')).toBeInTheDocument()
    })
  })

  it('redirects already-authenticated users', async () => {
    mockUseSession.mockReturnValue({
      data: { user: { email: 'owner@mail.local' } },
      isPending: false,
    })
    const { container } = renderPage()
    await waitFor(() => {
      expect(container.innerHTML).toBe('')
    })
  })

  it('shows loading state while config is being fetched', async () => {
    mockFetchAuthMode.mockImplementation(() => new Promise(() => {}))
    renderPage()
    expect(await screen.findByText('Loading configuration...')).toBeInTheDocument()
  })

  it('shows pending state while session check is in flight', async () => {
    mockUseSession.mockReturnValue({ data: null, isPending: true })
    renderPage()
    expect(await screen.findByText('Checking session...')).toBeInTheDocument()
  })

  it('calls signIn.email with hardcoded owner email in password mode', async () => {
    mockSignInEmail.mockResolvedValue({})
    renderPage()
    await waitFor(() => {
      expect(screen.getByLabelText('Password')).toBeInTheDocument()
    })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } })
    fireEvent.click(screen.getByText('Sign in'))
    await waitFor(() => {
      expect(mockSignInEmail).toHaveBeenCalledWith({
        email: 'owner@mail.local',
        password: 'password123',
      })
    })
  })

  it('calls signIn.email when input contains @ in full mode', async () => {
    mockFetchAuthMode.mockResolvedValue('full')
    mockSignInEmail.mockResolvedValue({})
    renderPage()
    await waitFor(() => {
      expect(screen.getByLabelText('Email or Username')).toBeInTheDocument()
    })
    fireEvent.change(screen.getByLabelText('Email or Username'), {
      target: { value: 'user@test.com' },
    })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } })
    fireEvent.click(screen.getByText('Sign in'))
    await waitFor(() => {
      expect(mockSignInEmail).toHaveBeenCalledWith({
        email: 'user@test.com',
        password: 'password123',
      })
    })
  })

  it('calls signIn.username when input has no @ in full mode', async () => {
    mockFetchAuthMode.mockResolvedValue('full')
    mockSignInUsername.mockResolvedValue({})
    renderPage()
    await waitFor(() => {
      expect(screen.getByLabelText('Email or Username')).toBeInTheDocument()
    })
    fireEvent.change(screen.getByLabelText('Email or Username'), {
      target: { value: 'johndoe' },
    })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } })
    fireEvent.click(screen.getByText('Sign in'))
    await waitFor(() => {
      expect(mockSignInUsername).toHaveBeenCalledWith({
        username: 'johndoe',
        password: 'password123',
      })
    })
  })

  it('button shows disabled state during sign-in', async () => {
    mockSignInEmail.mockImplementation(() => new Promise(() => {}))
    renderPage()
    await waitFor(() => {
      expect(screen.getByLabelText('Password')).toBeInTheDocument()
    })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } })
    fireEvent.click(screen.getByText('Sign in'))
    await waitFor(() => {
      expect(screen.getByText('Signing in...')).toBeInTheDocument()
    })
  })
})
