import { Field, FieldLabel, FieldContent, FieldError } from '@/components/ui/field'
import type { FieldErrorShape } from '@/components/shared/field-errors'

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
