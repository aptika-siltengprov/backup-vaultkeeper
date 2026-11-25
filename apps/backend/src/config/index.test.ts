import { describe, it, expect } from 'vitest'
import { config } from '../config/index.js'

describe('config', () => {
  it('has AUTH_MODE set to "password" for this env', () => {
    expect(config.authMode).toBe('password')
  })

  it('has required auth env vars', () => {
    expect(config.betterAuthSecret).toBeTruthy()
    expect(config.betterAuthUrl).toBeTruthy()
  })

  it('has AUTH_OWNER_PASSWORD from env', () => {
    expect(config.authOwnerPassword).toBe('test-owner-password')
  })

  it('defaults schedulerMaxCatchupMinutes to 60', () => {
    expect(config.schedulerMaxCatchupMinutes).toBe(60)
  })
})
