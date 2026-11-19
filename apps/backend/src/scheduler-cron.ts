import cron from 'node-cron'

interface CronFields {
  second: number[]
  minute: number[]
  hour: number[]
  dayOfMonth: number[]
  month: number[]
  dayOfWeek: number[]
}

/**
 * Checks if a cron expression matches the given date (to minute precision).
 * Uses node-cron's parse to expand the expression into value arrays.
 */
export function validate(expression: string): boolean {
  return cron.validate(expression)
}

export function cronMatches(expression: string, date: Date): boolean {
  const fields = cron.parse(expression) as unknown as CronFields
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
    (fields.dayOfWeek.includes(dw) || fields.dayOfWeek.includes(7))
  )
}
