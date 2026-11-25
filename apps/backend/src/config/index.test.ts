import { describe, it, expect } from 'vitest'
import { config, parseOptionalHttpUrlEnv, parseOptionalStringEnv } from '../config/index.js'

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

  it('defaults backupAlertWebhookUrl and backupAlertWebhookToken to undefined when unset', () => {
    expect(config.backupAlertWebhookUrl).toBeUndefined()
    expect(config.backupAlertWebhookToken).toBeUndefined()
  })

  it('validates BACKUP_ALERT_WEBHOOK_URL as optional HTTP/HTTPS URL', () => {
    expect(parseOptionalHttpUrlEnv('BACKUP_ALERT_WEBHOOK_URL', undefined)).toBeUndefined()
    expect(parseOptionalHttpUrlEnv('BACKUP_ALERT_WEBHOOK_URL', '   ')).toBeUndefined()
    expect(
      parseOptionalHttpUrlEnv('BACKUP_ALERT_WEBHOOK_URL', 'https://hooks.example.com/alert'),
    ).toBe('https://hooks.example.com/alert')
    expect(parseOptionalHttpUrlEnv('BACKUP_ALERT_WEBHOOK_URL', 'http://localhost:9000/hook')).toBe(
      'http://localhost:9000/hook',
    )
    expect(() => parseOptionalHttpUrlEnv('BACKUP_ALERT_WEBHOOK_URL', 'not-a-url')).toThrow(
      /Invalid BACKUP_ALERT_WEBHOOK_URL/,
    )
    expect(() =>
      parseOptionalHttpUrlEnv('BACKUP_ALERT_WEBHOOK_URL', 'ftp://files.example.com/hook'),
    ).toThrow(/http or https/)
  })

  it('trims optional string env vars and returns undefined when empty', () => {
    expect(parseOptionalStringEnv(undefined)).toBeUndefined()
    expect(parseOptionalStringEnv('  ')).toBeUndefined()
    expect(parseOptionalStringEnv(' secret-token ')).toBe('secret-token')
  })
})
