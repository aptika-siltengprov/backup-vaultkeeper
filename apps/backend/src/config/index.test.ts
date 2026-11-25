import { describe, it, expect } from 'vitest'
import {
  config,
  parseOptionalHttpUrlEnv,
  parseOptionalStringEnv,
  parsePositiveIntEnv,
} from '../config/index.js'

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

  it('defaults backupAlertOverdueCooldownHours to 24 and validates positive integers', () => {
    expect(config.backupAlertOverdueCooldownHours).toBe(24)
    expect(parsePositiveIntEnv('BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS', '12')).toBe(12)
    expect(() => parsePositiveIntEnv('BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS', '0')).toThrow(
      /Invalid environment variable BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS/,
    )
    expect(() => parsePositiveIntEnv('BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS', '-5')).toThrow(
      /Invalid environment variable BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS/,
    )
    expect(() => parsePositiveIntEnv('BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS', '1.5')).toThrow(
      /Invalid environment variable BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS/,
    )
  })
})
