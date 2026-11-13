/* eslint-disable @typescript-eslint/no-explicit-any */
import { Input } from '@/components/ui/input'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'

export interface TcpFieldsProps {
  form: any
  serverFieldErrors: Record<string, string[]>
}

export function TcpFields({ form, serverFieldErrors }: TcpFieldsProps) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <div className="col-span-2">
        <form.Field name="target_host">
          {(field: any) => (
            <FieldWrapper
              label="Target Host"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <Input
                id={field.name}
                value={field.state.value ?? ''}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="db.example.com or 198.51.100.5"
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>
      </div>
      <div>
        <form.Field name="target_port">
          {(field: any) => (
            <FieldWrapper
              label="Port"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <Input
                id={field.name}
                value={field.state.value ?? ''}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="5432"
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>
      </div>
    </div>
  )
}
