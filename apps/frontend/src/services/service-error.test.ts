import { describe, expect, it } from 'vitest'
import { toServiceError } from './service-error'

describe('toServiceError', () => {
  it('handles AbortError DOMException', () => {
    const abortErr = new DOMException('The operation was aborted', 'AbortError')
    expect(toServiceError(abortErr)).toEqual({
      success: false,
      error: 'Request was cancelled',
    })
  })

  it('handles standard Error instances', () => {
    const err = new Error('Network timeout')
    expect(toServiceError(err)).toEqual({
      success: false,
      error: 'Network timeout',
    })
  })

  it('handles unknown non-error values', () => {
    expect(toServiceError('some string')).toEqual({
      success: false,
      error: 'An error occurred',
    })
    expect(toServiceError(null)).toEqual({
      success: false,
      error: 'An error occurred',
    })
  })
})
