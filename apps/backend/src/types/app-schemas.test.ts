import { describe, it, expect } from 'vitest'
import { appValidationSchema } from './app-schemas.js'

function validInput() {
  return {
    name: 'Test App',
    url: 'https://example.com',
    status: 'active' as const,
  }
}

describe('appValidationSchema cron refinement', () => {
  it('rejects backup_schedule with invalid cron expression', () => {
    const result = appValidationSchema.safeParse({
      ...validInput(),
      backup_schedule: 'not-a-cron',
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      const fields = result.error.issues.map((i) => i.path.join('.'))
      expect(fields).toContain('backup_schedule')
    }
  })

  it('rejects verification_schedule with invalid cron expression', () => {
    const result = appValidationSchema.safeParse({
      ...validInput(),
      verification_schedule: 'bad-cron',
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      const fields = result.error.issues.map((i) => i.path.join('.'))
      expect(fields).toContain('verification_schedule')
    }
  })

  it('accepts valid backup_schedule', () => {
    const result = appValidationSchema.safeParse({
      ...validInput(),
      backup_schedule: '0 2 * * *',
    })
    expect(result.success).toBe(true)
  })

  it('accepts valid verification_schedule', () => {
    const result = appValidationSchema.safeParse({
      ...validInput(),
      verification_schedule: '*/15 * * * *',
    })
    expect(result.success).toBe(true)
  })

  it('accepts null backup_schedule', () => {
    const result = appValidationSchema.safeParse({
      ...validInput(),
      backup_schedule: null,
    })
    expect(result.success).toBe(true)
  })

  it('accepts null verification_schedule', () => {
    const result = appValidationSchema.safeParse({
      ...validInput(),
      verification_schedule: null,
    })
    expect(result.success).toBe(true)
  })

  it('accepts undefined backup_schedule (omitted)', () => {
    const result = appValidationSchema.safeParse(validInput())
    expect(result.success).toBe(true)
  })

  it('accepts empty string backup_schedule', () => {
    const result = appValidationSchema.safeParse({
      ...validInput(),
      backup_schedule: '',
    })
    expect(result.success).toBe(true)
  })
})
