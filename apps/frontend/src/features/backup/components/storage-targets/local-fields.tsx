import { Input } from '@/components/ui/input'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'
import type { LocalFieldsProps } from './sub-component-types'

export function LocalFields({ Field, serverFieldErrors, clearServerError }: LocalFieldsProps) {
  return (
    <Field name="localPath">
      {(field) => (
        <FieldWrapper
          label="Path"
          htmlFor={field.name}
          invalid={
            field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
          }
          errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
        >
          <Input
            id={field.name}
            name={field.name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(e) => {
              field.handleChange(e.target.value)
              clearServerError(field.name)
            }}
            placeholder="/mnt/backups"
          />
        </FieldWrapper>
      )}
    </Field>
  )
}
