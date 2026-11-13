import { describe, it, expect, vi, beforeEach } from 'vitest'
import { apiFetch, apiMutate } from './http-client'

describe('http-client', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('apiFetch', () => {
    it('returns parsed json on 200 response', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ id: 1, name: 'Test' }),
      } as Response)

      const res = await apiFetch<{ id: number; name: string }>('/api/test')
      expect(res).toEqual({ id: 1, name: 'Test' })
    })

    it('throws error with message on non-ok response', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: () => Promise.resolve({ message: 'Invalid payload' }),
      } as Response)

      await expect(apiFetch('/api/test')).rejects.toThrow('Invalid payload')
    })

    it('throws error with error field on non-ok response', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ error: 'Server crashed' }),
      } as Response)

      await expect(apiFetch('/api/test')).rejects.toThrow('Server crashed')
    })

    it('throws status error when response body is not json or empty', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 502,
        json: () => Promise.reject(new Error('SyntaxError')),
      } as Response)

      await expect(apiFetch('/api/test')).rejects.toThrow('Request failed with status 502')
    })
  })

  describe('apiMutate', () => {
    it('returns success and data on ok response', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ id: 42 }),
      } as Response)

      const result = await apiMutate<{ id: number }>('/api/items', {
        method: 'POST',
        body: { name: 'New Item' },
      })

      expect(result).toEqual({ success: true, data: { id: 42 } })
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/items',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ name: 'New Item' }),
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    })

    it('applies transform function when provided', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ raw_val: 'hello' }),
      } as Response)

      const result = await apiMutate<string, { raw_val: string }>('/api/items', {
        method: 'POST',
        transform: (raw) => raw.raw_val.toUpperCase(),
      })

      expect(result).toEqual({ success: true, data: 'HELLO' })
    })

    it('handles empty response (204) cleanly', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 204,
        json: () => Promise.reject(new Error('no content')),
      } as Response)

      const result = await apiMutate('/api/items/1', {
        method: 'DELETE',
      })

      expect(result).toEqual({ success: true, data: {} })
    })

    it('returns failure with message and fieldErrors on 400', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: () =>
          Promise.resolve({
            message: 'Validation failed',
            fieldErrors: { name: ['Name is required'] },
          }),
      } as Response)

      const result = await apiMutate('/api/items', {
        method: 'POST',
        body: {},
      })

      expect(result).toEqual({
        success: false,
        error: 'Validation failed',
        fieldErrors: { name: ['Name is required'] },
      })
    })

    it('uses fallback error when response has no message or error', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({}),
      } as Response)

      const result = await apiMutate('/api/items', {
        method: 'POST',
        fallbackError: 'Could not create item',
      })

      expect(result).toEqual({
        success: false,
        error: 'Could not create item',
        fieldErrors: undefined,
      })
    })

    it('catches AbortError DOMException and normalizes message', async () => {
      const abortErr = new DOMException('The operation was aborted', 'AbortError')
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(abortErr)

      const result = await apiMutate('/api/items', {
        method: 'POST',
      })

      expect(result).toEqual({
        success: false,
        error: 'Request was cancelled',
      })
    })

    it('catches generic Error and extracts message', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network error'))

      const result = await apiMutate('/api/items', {
        method: 'POST',
      })

      expect(result).toEqual({
        success: false,
        error: 'Network error',
      })
    })

    it('catches non-Error throw and returns fallback message', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce('raw string throw')

      const result = await apiMutate('/api/items', {
        method: 'POST',
      })

      expect(result).toEqual({
        success: false,
        error: 'An error occurred',
      })
    })
  })
})
