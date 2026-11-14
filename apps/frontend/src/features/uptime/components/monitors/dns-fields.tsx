/* eslint-disable @typescript-eslint/no-explicit-any */
import { Input } from '@/components/ui/input'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'
import type { DnsRecordType } from '../../schemas/monitor-form-adapter.js'

export interface DnsFieldsProps {
  form: any
  serverFieldErrors: Record<string, string[]>
}

export function DnsFields({ form, serverFieldErrors }: DnsFieldsProps) {
  return (
    <div className="space-y-3">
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
                  placeholder="api.example.com"
                  className="h-8 text-xs font-mono"
                />
              </FieldWrapper>
            )}
          </form.Field>
        </div>
        <div>
          <form.Field name="dns_record_type">
            {(field: any) => (
              <FieldWrapper label="Record Type" htmlFor={field.name}>
                <select
                  id={field.name}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value as DnsRecordType)}
                  className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                >
                  <option value="A">A</option>
                  <option value="AAAA">AAAA</option>
                  <option value="CNAME">CNAME</option>
                  <option value="MX">MX</option>
                  <option value="TXT">TXT</option>
                  <option value="NS">NS</option>
                </select>
              </FieldWrapper>
            )}
          </form.Field>
        </div>
      </div>
      <div>
        <form.Field name="dns_expected_value">
          {(field: any) => (
            <FieldWrapper
              label="Expected Value"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <Input
                id={field.name}
                value={field.state.value ?? ''}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="Expected IP, CNAME, or TXT record content"
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>
      </div>
    </div>
  )
}
