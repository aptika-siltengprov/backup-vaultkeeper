import fs from 'node:fs/promises'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { testLocalConnection } from './local-tester.js'

describe('testLocalConnection', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('returns success for a writable directory', async () => {
    const result = await testLocalConnection('/tmp')
    expect(result).toEqual({
      success: true,
      message: "Connected to local path '/tmp'",
    })
  })

  it('returns error for a non-existent path', async () => {
    const result = await testLocalConnection('/nonexistent-path-for-testing')
    expect(result).toEqual({
      success: false,
      error: "Local: path '/nonexistent-path-for-testing' does not exist",
    })
  })

  it('handles null or empty path', async () => {
    const result = await testLocalConnection(null)
    expect(result).toEqual({
      success: false,
      error: 'Local: path is required',
    })
  })

  it('times out after 5 seconds', async () => {
    vi.useFakeTimers()
    // Mock fs.access to hang
    vi.spyOn(fs, 'access').mockImplementation(() => new Promise(() => {}))

    const promise = testLocalConnection('/tmp')

    // Advance timers by 5 seconds
    await vi.advanceTimersByTimeAsync(5000)

    const result = await promise
    expect(result).toEqual({
      success: false,
      error: 'Local: connection timeout',
    })

    vi.useRealTimers()
  })
})
