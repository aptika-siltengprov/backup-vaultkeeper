import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const mockSignInEmail = vi.fn()
const mockSignInUsername = vi.fn()
const mockUseSession = vi.fn()

vi.mock('@/lib/auth-client', () => ({
  useSession: () => mockUseSession(),
  authClient: {
    signIn: {
      email: (...args: unknown[]) => mockSignInEmail(...args),
      username: (...args: unknown[]) => mockSignInUsername(...args),
    },
  },
}))

import { LoginPage } from './login-page'

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseSession.mockReturnValue({ data: null, isPending: false })
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mode: 'password' }),
    })
  })

  const renderPage = () =>
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )

  it('renders password field and no email field in password mode', async () => {
    renderPage()
    await waitFor(() => {
      expect(screen.getByLabelText('Password')).toBeInTheDocument()
    })
    expect(screen.queryByLabelText('Email or Username')).not.toBeInTheDocument()
  })

  it('renders email/username field in full mode', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mode: 'full' }),
    })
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

  it('shows loading state while config is being fetched', () => {
    globalThis.fetch = vi.fn().mockImplementation(() => new Promise(() => {}))
    renderPage()
    expect(screen.getByText('Loading configuration...')).toBeInTheDocument()
  })

  it('shows pending state while session check is in flight', () => {
    mockUseSession.mockReturnValue({ data: null, isPending: true })
    renderPage()
    expect(screen.getByText('Checking session...')).toBeInTheDocument()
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
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mode: 'full' }),
    })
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
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mode: 'full' }),
    })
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
