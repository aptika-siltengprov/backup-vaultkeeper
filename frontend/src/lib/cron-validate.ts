import { CronExpressionParser } from 'cron-parser'

export function validateCron(expression: string): boolean {
  const trimmed = expression.trim()
  const fields = trimmed.split(/\s+/)
  if (fields.length !== 5) return false
  try {
    CronExpressionParser.parse(trimmed)
    return true
  } catch {
    return false
  }
}
