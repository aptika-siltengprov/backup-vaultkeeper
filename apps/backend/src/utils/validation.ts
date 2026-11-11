import { AppError } from './app-error.js'

/**
 * Parses and validates input using the given Zod schema, throwing AppError
 * with field-level error messages on failure.
 */
export function parseOrThrow<T>(
  schema: {
    safeParse(
      data: unknown,
    ):
      | { success: true; data: T }
      | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } }
  },
  body: unknown,
): T {
  const result = schema.safeParse(body)
  if (!result.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of result.error.issues) {
      const field = issue.path.join('.')
      if (!fieldErrors[field]) {
        fieldErrors[field] = []
      }
      fieldErrors[field].push(issue.message)
    }
    throw new AppError('Validation failed', 400, true, fieldErrors)
  }
  return result.data
}

/**
 * Parses and validates an ID parameter or query value, requiring a positive integer.
 * Throws a 400 AppError if missing or invalid.
 */
export function parseId(value: unknown, label = 'id'): number {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    throw new AppError(`${label} is required`, 400)
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new AppError(`${label} must be a positive integer`, 400)
  }
  const num = Number(value)
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`${label} must be a positive integer`, 400)
  }
  return num
}
