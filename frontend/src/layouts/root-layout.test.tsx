import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const mockSignOut = vi.fn()
const mockUseSession = vi.fn()

vi.mock('@/lib/auth-client', () => ({
  useSession: () => mockUseSession(),
  authClient: {
    signOut: (...args: unknown[]) => mockSignOut(...args),
  },
}))

import { RootLayout } from './root-layout'

describe('RootLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseSession.mockReturnValue({
      data: { user: { email: 'owner@mail.local' } },
      isPending: false,
    })
  })

  it('renders sign-out button when authenticated', () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route element={<RootLayout />}>
            <Route path="/" element={<div>Home</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('Sign Out')).toBeInTheDocument()
  })

  it('does not render sign-out button when not authenticated', () => {
    mockUseSession.mockReturnValue({ data: null, isPending: false })
    render(
      <MemoryRouter>
        <Routes>
          <Route element={<RootLayout />}>
            <Route path="/" element={<div>Home</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByText('Sign Out')).not.toBeInTheDocument()
  })

  it('calls signOut on sign-out button click and navigates to /login', async () => {
    mockSignOut.mockImplementation(({ fetchOptions }) => {
      fetchOptions.onSuccess()
      return Promise.resolve()
    })
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<RootLayout />}>
            <Route path="/" element={<div>Home</div>} />
          </Route>
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByText('Sign Out'))
    await vi.waitFor(() => {
      expect(mockSignOut).toHaveBeenCalled()
    })
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })
})
