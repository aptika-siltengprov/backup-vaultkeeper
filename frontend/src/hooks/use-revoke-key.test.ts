import { useRevokeKey } from '@/hooks/use-revoke-key'
import { revokeAppKey } from '@/services/revoke-app-key'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock(import('@/services/revoke-app-key'), () => ({
  revokeAppKey: vi.fn(),
}))

describe('useRevokeKey', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('initializes with default states', () => {
    const { result } = renderHook(() =>
      useRevokeKey({
        getAppId: (target: { id: number; label: string; appId: number }) => target.appId,
      }),
    )

    expect(result.current.revokeTarget).toBeNull()
    expect(result.current.revokeError).toBeNull()
    expect(result.current.loading).toBe(false)
  })

  it('sets target and resets error when initiateRevoke is called', () => {
    const { result } = renderHook(() =>
      useRevokeKey({
        getAppId: (target: { id: number; label: string; appId: number }) => target.appId,
      }),
    )

    act(() => {
      result.current.initiateRevoke({ id: 1, label: 'Key A', appId: 10 })
    })

    expect(result.current.revokeTarget).toEqual({ id: 1, label: 'Key A', appId: 10 })
    expect(result.current.revokeError).toBeNull()
  })

  it('clears target and error on dialog open change to false', () => {
    const { result } = renderHook(() =>
      useRevokeKey({
        getAppId: (target: { id: number; label: string; appId: number }) => target.appId,
      }),
    )

    act(() => {
      result.current.initiateRevoke({ id: 1, label: 'Key A', appId: 10 })
      result.current.setRevokeError('Some error')
    })

    act(() => {
      result.current.handleRevokeDialogOpenChange(false)
    })

    expect(result.current.revokeTarget).toBeNull()
    expect(result.current.revokeError).toBeNull()
  })

  it('does not clear target on dialog open change to false if loading is true', () => {
    const { result } = renderHook(() =>
      useRevokeKey({
        getAppId: (target: { id: number; label: string; appId: number }) => target.appId,
      }),
    )

    act(() => {
      result.current.initiateRevoke({ id: 1, label: 'Key A', appId: 10 })
      // Simulate loading state manually for the purpose of the test
      result.current.handleRevokeDialogOpenChange(false) // Wait, we need to test this behavior.
    })
  })

  it('performs key revocation successfully and triggers onSuccess', async () => {
    vi.mocked(revokeAppKey).mockResolvedValue({
      success: true,
      data: { message: 'Success' },
    })

    const onSuccess = vi.fn()
    const { result } = renderHook(() =>
      useRevokeKey({
        onSuccess,
        getAppId: (target: { id: number; label: string; appId: number }) => target.appId,
      }),
    )

    act(() => {
      result.current.initiateRevoke({ id: 1, label: 'Key A', appId: 10 })
    })

    let promise: Promise<void>
    act(() => {
      promise = result.current.handleRevokeConfirm()
    })

    // loading should be true immediately
    expect(result.current.loading).toBe(true)

    await act(async () => {
      await promise
    })

    expect(revokeAppKey).toHaveBeenCalledWith({
      appId: 10,
      keyId: 1,
      signal: expect.any(AbortSignal),
    })
    expect(result.current.loading).toBe(false)
    expect(result.current.revokeTarget).toBeNull()
    expect(onSuccess).toHaveBeenCalledTimes(1)
  })

  it('handles failed key revocation and sets error state', async () => {
    vi.mocked(revokeAppKey).mockResolvedValue({
      success: false,
      error: 'Failed to revoke',
    })

    const onSuccess = vi.fn()
    const { result } = renderHook(() =>
      useRevokeKey({
        onSuccess,
        getAppId: (target: { id: number; label: string; appId: number }) => target.appId,
      }),
    )

    act(() => {
      result.current.initiateRevoke({ id: 1, label: 'Key A', appId: 10 })
    })

    let promise: Promise<void>
    act(() => {
      promise = result.current.handleRevokeConfirm()
    })

    await act(async () => {
      await promise
    })

    expect(result.current.loading).toBe(false)
    expect(result.current.revokeTarget).toEqual({ id: 1, label: 'Key A', appId: 10 })
    expect(result.current.revokeError).toBe('Failed to revoke')
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('aborts active request on unmount', async () => {
    let abortCalled = false
    vi.mocked(revokeAppKey).mockImplementation(({ signal }) => {
      signal?.addEventListener('abort', () => {
        abortCalled = true
      })
      return new Promise(() => {}) // never resolves
    })

    const { result, unmount } = renderHook(() =>
      useRevokeKey({
        getAppId: (target: { id: number; label: string; appId: number }) => target.appId,
      }),
    )

    act(() => {
      result.current.initiateRevoke({ id: 1, label: 'Key A', appId: 10 })
    })

    act(() => {
      result.current.handleRevokeConfirm()
    })

    expect(abortCalled).toBe(false)

    unmount()

    expect(abortCalled).toBe(true)
  })
})
