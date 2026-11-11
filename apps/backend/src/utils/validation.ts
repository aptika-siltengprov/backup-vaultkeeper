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
