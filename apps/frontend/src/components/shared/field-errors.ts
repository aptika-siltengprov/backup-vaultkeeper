export type FieldErrorShape = { message?: string } | undefined

export function getFieldErrors(errors: unknown[]): FieldErrorShape[] {
  return errors.map((err) => {
    if (typeof err === 'string') return { message: err }
    if (err && typeof err === 'object' && 'message' in err) {
      return { message: String((err as { message?: unknown }).message ?? err) }
    }
    return { message: String(err) }
  })
}

export function mergeErrors(
  formApiErrors: unknown[],
  serverFieldErrors?: string[],
): FieldErrorShape[] {
  return [
    ...getFieldErrors(formApiErrors),
    ...(serverFieldErrors?.map((msg) => ({ message: msg })) || []),
  ]
}
