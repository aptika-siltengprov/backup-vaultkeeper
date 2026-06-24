import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CreateKeyDialog } from './create-key-dialog'

const mockInvalidate = vi.fn()

vi.mock(
  import('@tanstack/react-router'),
  () =>
    ({
      useRouter: () => ({ invalidate: mockInvalidate }),
    }) as unknown as Partial<typeof import('@tanstack/react-router')>,
)

if (typeof window !== 'undefined' && !window.PointerEvent) {
  class MockPointerEvent extends Event {
    button: number
    ctrlKey: boolean
    constructor(type: string, props: Record<string, unknown> = {}) {
      super(type, props)
      this.button = (props.button as number) || 0
      this.ctrlKey = (props.ctrlKey as boolean) || false
    }
  }
  window.PointerEvent = MockPointerEvent as unknown as typeof PointerEvent
}

if (typeof window !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn()
}

if (typeof window !== 'undefined' && !window.scrollTo) {
  window.scrollTo = vi.fn()
}

const mockRawKey = 'mw_7f3a8c2e9b1d4f6a0c3e5d8b7a9f0c2e4d6a8b0c3e5f7a9b1d4f6a0c2e3d5f7'

const mockCreateResponse = {
  id: 1,
  label: 'Production Key',
  key: mockRawKey,
  key_prefix: 'mw_7f3a',
  created_at: '2026-06-10T12:00:00.000Z',
}

function renderDialog(open = true) {
  const onOpenChange = vi.fn()
  const result = render(<CreateKeyDialog appId={1} open={open} onOpenChange={onOpenChange} />)
  return { onOpenChange, ...result }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()

  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    writable: true,
    configurable: true,
  })
})

describe('CreateKeyDialog', () => {
  it('renders in input state with label field and submit button when open', () => {
    renderDialog()

    expect(screen.getByRole('heading', { name: /create key/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /create key/i })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Production Key')).toBeInTheDocument()
  })

  it('does not render content when closed', () => {
    renderDialog(false)

    expect(screen.queryByText('Create Key')).not.toBeInTheDocument()
  })

  it('shows validation error for empty label on submit', async () => {
    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /create key/i }))

    await waitFor(() => {
      expect(screen.getByText('Label is required')).toBeInTheDocument()
    })
  })

  it('shows validation error for whitespace-only label on submit', async () => {
    renderDialog()

    const input = screen.getByPlaceholderText('Production Key')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: /create key/i }))

    await waitFor(() => {
      expect(screen.getByText('Label is required')).toBeInTheDocument()
    })
  })

  it('shows validation error for label longer than 50 characters', async () => {
    renderDialog()

    const input = screen.getByPlaceholderText('Production Key')
    fireEvent.change(input, { target: { value: 'a'.repeat(51) } })
    fireEvent.click(screen.getByRole('button', { name: /create key/i }))

    await waitFor(() => {
      expect(screen.getByText('Label must not exceed 50 characters')).toBeInTheDocument()
    })
  })

  it('calls POST /api/apps/:appId/keys with label on submit', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockCreateResponse),
    } as Response)

    renderDialog()

    const input = screen.getByPlaceholderText('Production Key')
    fireEvent.change(input, { target: { value: 'Production Key' } })
    fireEvent.click(screen.getByRole('button', { name: /create key/i }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe('/api/apps/1/keys')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe(JSON.stringify({ label: 'Production Key' }))
  })

  it('transitions to reveal state showing raw key on success', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockCreateResponse),
    } as Response)

    renderDialog()

    const input = screen.getByPlaceholderText('Production Key')
    fireEvent.change(input, { target: { value: 'Production Key' } })
    fireEvent.click(screen.getByRole('button', { name: /create key/i }))

    await waitFor(() => {
      expect(screen.getByDisplayValue(mockRawKey)).toBeInTheDocument()
    })

    expect(screen.getByRole('button', { name: /copy to clipboard/i })).toBeInTheDocument()
  })

  it('displays warning message in reveal state', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockCreateResponse),
    } as Response)

    renderDialog()

    const input = screen.getByPlaceholderText('Production Key')
    fireEvent.change(input, { target: { value: 'Production Key' } })
    fireEvent.click(screen.getByRole('button', { name: /create key/i }))

    await waitFor(() => {
      expect(
        screen.getByText("Copy this key now. You won't be able to see it again."),
      ).toBeInTheDocument()
    })
  })

  it('copies key to clipboard when copy button is clicked', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockCreateResponse),
    } as Response)

    renderDialog()

    const input = screen.getByPlaceholderText('Production Key')
    fireEvent.change(input, { target: { value: 'Production Key' } })
    fireEvent.click(screen.getByRole('button', { name: /create key/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /copy to clipboard/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /copy to clipboard/i }))

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(mockRawKey)
  })

  it('handles copy to clipboard failure by showing fallback instructions', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('Blocked')) },
      writable: true,
      configurable: true,
    })

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockCreateResponse),
    } as Response)

    renderDialog()

    const input = screen.getByPlaceholderText('Production Key')
    fireEvent.change(input, { target: { value: 'Production Key' } })
    fireEvent.click(screen.getByRole('button', { name: /create key/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /copy to clipboard/i })).toBeInTheDocument()
    })

    const copyBtn = screen.getByRole('button', { name: /copy to clipboard/i })
    fireEvent.click(copyBtn)

    await waitFor(() => {
      expect(screen.getByText(/Failed to copy automatically/i)).toBeInTheDocument()
    })
  })

  it('shows error message and stays in input state on API error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ message: 'Label already exists' }),
    } as Response)

    renderDialog()

    const input = screen.getByPlaceholderText('Production Key')
    fireEvent.change(input, { target: { value: 'Duplicate Label' } })
    fireEvent.click(screen.getByRole('button', { name: /create key/i }))

    await waitFor(() => {
      expect(screen.getByText('Label already exists')).toBeInTheDocument()
    })

    expect(screen.getByPlaceholderText('Production Key')).toBeInTheDocument()
    expect(screen.queryByDisplayValue(mockRawKey)).not.toBeInTheDocument()
  })

  it('clears raw key and calls router.invalidate() when dialog is dismissed after key creation', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockCreateResponse),
    } as Response)

    const { onOpenChange } = renderDialog()

    const input = screen.getByPlaceholderText('Production Key')
    fireEvent.change(input, { target: { value: 'Production Key' } })
    fireEvent.click(screen.getByRole('button', { name: /create key/i }))

    await waitFor(() => {
      expect(screen.getByDisplayValue(mockRawKey)).toBeInTheDocument()
    })

    const doneButton = screen.getByRole('button', { name: 'Done' })
    fireEvent.click(doneButton)

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    expect(mockInvalidate).toHaveBeenCalledTimes(1)

    expect(screen.getByPlaceholderText('Production Key')).toBeInTheDocument()
    expect(screen.queryByDisplayValue(mockRawKey)).not.toBeInTheDocument()
  })

  it('does not call router.invalidate() when dialog is dismissed without creating a key', async () => {
    const { onOpenChange } = renderDialog()

    const cancelButton = screen.getByRole('button', { name: /cancel/i })
    fireEvent.click(cancelButton)

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    expect(mockInvalidate).not.toHaveBeenCalled()
  })
})
