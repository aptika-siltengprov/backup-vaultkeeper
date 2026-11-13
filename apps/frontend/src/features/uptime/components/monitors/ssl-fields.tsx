/* eslint-disable @typescript-eslint/no-explicit-any */
import { Input } from '@/components/ui/input'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'

export interface SslFieldsProps {
  form: any
  serverFieldErrors: Record<string, string[]>
}

export function SslFields({ form, serverFieldErrors }: SslFieldsProps) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <div>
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
                placeholder="example.com"
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>
      </div>
      <div>
        <form.Field name="target_port">
          {(field: any) => (
            <FieldWrapper label="Port" htmlFor={field.name}>
              <Input
                id={field.name}
                value={field.state.value ?? '443'}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="443"
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>
      </div>
      <div>
        <form.Field name="ssl_warn_days">
          {(field: any) => (
            <FieldWrapper
              label="Warn Days Before Expiry"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <Input
                id={field.name}
                type="number"
                min={1}
                max={365}
                value={field.state.value}
                onChange={(e) => field.handleChange(Number(e.target.value))}
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>
      </div>
    </div>
  )
}
