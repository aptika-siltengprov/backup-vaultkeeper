import { describe, it, expect, vi } from 'vitest'

const mockConfig = vi.hoisted(() => ({
  authMode: 'password' as 'password' | 'full',
}))

vi.mock(import('../../config/index.js'), async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    config: {
      ...actual.config,
      get authMode() {
        return mockConfig.authMode
      },
    },
  }
})

import { getAuthConfig } from './auth-config-service.js'

describe('auth-config-service', () => {
  it('returns current auth mode', () => {
    mockConfig.authMode = 'password'
    expect(getAuthConfig()).toEqual({ mode: 'password' })

    mockConfig.authMode = 'full'
    expect(getAuthConfig()).toEqual({ mode: 'full' })
  })
})
