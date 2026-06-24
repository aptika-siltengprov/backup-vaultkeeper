import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RegenerateTriggerDialog } from './regenerate-trigger-dialog'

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

const mockTriggerToken = 'tr_a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6'

const mockApiResponse = {
  trigger_token: mockTriggerToken,
}

function renderDialog(open = true) {
  const onOpenChange = vi.fn()
  const result = render(
    <RegenerateTriggerDialog appId={1} open={open} onOpenChange={onOpenChange} />,
  )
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

describe('RegenerateTriggerDialog', () => {
  it('renders confirm step with warning when open', () => {
    renderDialog()

    expect(screen.getByRole('heading', { name: /regenerate trigger token/i })).toBeInTheDocument()
    expect(screen.getByText(/this will invalidate the current trigger token/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /regenerate/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument()
  })

  it('does not render content when closed', () => {
    renderDialog(false)

    expect(screen.queryByText(/regenerate trigger token/i)).not.toBeInTheDocument()
  })

  it('calls POST /api/apps/:appId/trigger-token/regenerate on confirm', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockApiResponse),
    } as Response)

    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /regenerate/i }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe('/api/apps/1/trigger-token/regenerate')
    expect(init?.method).toBe('POST')
  })

  it('transitions to reveal state showing trigger token on success', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockApiResponse),
    } as Response)

    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /regenerate/i }))

    await waitFor(() => {
      expect(screen.getByDisplayValue(mockTriggerToken)).toBeInTheDocument()
    })

    expect(screen.getByRole('button', { name: /copy to clipboard/i })).toBeInTheDocument()
  })

  it('displays warning message in reveal state', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockApiResponse),
    } as Response)

    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /regenerate/i }))

    await waitFor(() => {
      expect(
        screen.getByText("Copy this token now. You won't be able to see it again."),
      ).toBeInTheDocument()
    })
  })

  it('copies token to clipboard when copy button is clicked', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockApiResponse),
    } as Response)

    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /regenerate/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /copy to clipboard/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /copy to clipboard/i }))

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(mockTriggerToken)
  })

  it('handles copy to clipboard failure by showing fallback instructions', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('Blocked')) },
      writable: true,
      configurable: true,
    })

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockApiResponse),
    } as Response)

    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /regenerate/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /copy to clipboard/i })).toBeInTheDocument()
    })

    const copyBtn = screen.getByRole('button', { name: /copy to clipboard/i })
    fireEvent.click(copyBtn)

    await waitFor(() => {
      expect(screen.getByText(/Failed to copy automatically/i)).toBeInTheDocument()
    })
  })

  it('shows error message and stays in confirm state on API error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ message: 'App not found' }),
    } as Response)

    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /regenerate/i }))

    await waitFor(() => {
      expect(screen.getByText('App not found')).toBeInTheDocument()
    })

    expect(screen.getByRole('button', { name: /regenerate/i })).toBeInTheDocument()
    expect(screen.queryByDisplayValue(mockTriggerToken)).not.toBeInTheDocument()
  })

  it('calls router.invalidate() when dialog is dismissed after regeneration', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockApiResponse),
    } as Response)

    const { onOpenChange } = renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /regenerate/i }))

    await waitFor(() => {
      expect(screen.getByDisplayValue(mockTriggerToken)).toBeInTheDocument()
    })

    const doneButton = screen.getByRole('button', { name: 'Done' })
    fireEvent.click(doneButton)

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    expect(mockInvalidate).toHaveBeenCalledTimes(1)
  })

  it('does not call router.invalidate() when dismissed without regenerating', async () => {
    const { onOpenChange } = renderDialog()

    const cancelButton = screen.getByRole('button', { name: /cancel/i })
    fireEvent.click(cancelButton)

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    expect(mockInvalidate).not.toHaveBeenCalled()
  })
})
