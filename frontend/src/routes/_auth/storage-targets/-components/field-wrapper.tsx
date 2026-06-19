import { Field, FieldLabel, FieldContent, FieldError } from '@/components/ui/field'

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

interface FieldWrapperProps {
  label: string
  htmlFor?: string
  errors?: FieldErrorShape[]
  invalid?: boolean
  children: React.ReactNode
}

export function FieldWrapper({ label, htmlFor, errors, invalid, children }: FieldWrapperProps) {
  return (
    <Field data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
      <FieldContent>{children}</FieldContent>
      <FieldError errors={errors} />
    </Field>
  )
}
