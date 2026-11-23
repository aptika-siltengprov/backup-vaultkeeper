import cron from 'node-cron'

export interface CronFields {
  second: number[]
  minute: number[]
  hour: number[]
  dayOfMonth: number[]
  month: number[]
  dayOfWeek: number[]
}

/**
 * Validates that a cron expression is a valid 5-field UTC cron expression.
 * Rejects 6-field (seconds) or malformed expressions.
 */
export function validateFiveFieldCron(expression: string): boolean {
  const trimmed = expression.trim()
  if (trimmed.split(/\s+/).length !== 5) return false
  return cron.validate(trimmed)
}

export function parseFiveFieldCron(expression: string): CronFields {
  const trimmed = expression.trim()
  if (!validateFiveFieldCron(trimmed)) {
    throw new Error(`Invalid 5-field cron expression: ${expression}`)
  }
  return cron.parse(trimmed) as unknown as CronFields
}

export function cronFieldsMatchDate(fields: CronFields, date: Date): boolean {
  const m = date.getUTCMinutes()
  const h = date.getUTCHours()
  const d = date.getUTCDate()
  const mo = date.getUTCMonth() + 1
  const dw = date.getUTCDay()

  return (
    fields.minute.includes(m) &&
    fields.hour.includes(h) &&
    fields.dayOfMonth.includes(d) &&
    fields.month.includes(mo) &&
    (fields.dayOfWeek.includes(dw) || (dw === 0 && fields.dayOfWeek.includes(7)))
  )
}

export function cronMatches(expression: string, date: Date): boolean {
  const fields = parseFiveFieldCron(expression)
  return cronFieldsMatchDate(fields, date)
}

export function getNextCronRun(expr: string | null, from = new Date()): string | null {
  if (!expr) return null
  let fields: CronFields
  try {
    fields = parseFiveFieldCron(expr)
  } catch {
    return null
  }

  const cursor = new Date(from.getTime())
  cursor.setUTCSeconds(0, 0)
  cursor.setUTCMinutes(cursor.getUTCMinutes() + 1)

  const limit = 366 * 24 * 60
  for (let i = 0; i < limit; i++) {
    if (cronFieldsMatchDate(fields, cursor)) {
      return cursor.toISOString()
    }
    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1)
  }
  return null
}
