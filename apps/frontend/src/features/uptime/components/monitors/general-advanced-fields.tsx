/* eslint-disable @typescript-eslint/no-explicit-any */
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'

export interface GeneralAdvancedFieldsProps {
  form: any
  serverFieldErrors: Record<string, string[]>
}

export function GeneralAdvancedFields({ form, serverFieldErrors }: GeneralAdvancedFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-4 gap-2.5">
        <form.Field name="timeout_ms">
          {(field: any) => (
            <FieldWrapper
              label="Timeout (ms)"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <Input
                id={field.name}
                type="number"
                value={field.state.value}
                onChange={(e) => field.handleChange(Number(e.target.value))}
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>

        <form.Field name="retry_attempts">
          {(field: any) => (
            <FieldWrapper
              label="Retry Attempts"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <Input
                id={field.name}
                type="number"
                value={field.state.value}
                onChange={(e) => field.handleChange(Number(e.target.value))}
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>

        <form.Field name="retry_interval_ms">
          {(field: any) => (
            <FieldWrapper
              label="Retry Gap (ms)"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <Input
                id={field.name}
                type="number"
                value={field.state.value}
                onChange={(e) => field.handleChange(Number(e.target.value))}
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>

        <form.Field name="failure_threshold">
          {(field: any) => (
            <FieldWrapper
              label="Fail Threshold"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <Input
                id={field.name}
                type="number"
                value={field.state.value}
                onChange={(e) => field.handleChange(Number(e.target.value))}
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <form.Field name="degraded_threshold_ms">
          {(field: any) => (
            <FieldWrapper
              label="Degraded Latency Threshold (ms)"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <Input
                id={field.name}
                value={field.state.value}
                placeholder="e.g. 1500"
                onChange={(e) => field.handleChange(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>

        <form.Field name="incident_on_degraded">
          {(field: any) => (
            <div className="flex items-center space-x-2 pt-5">
              <Checkbox
                id={field.name}
                checked={field.state.value}
                onCheckedChange={(val) => field.handleChange(Boolean(val))}
              />
              <Label htmlFor={field.name} className="text-[11px] cursor-pointer">
                Open incident on degradation
              </Label>
            </div>
          )}
        </form.Field>
      </div>
    </>
  )
}
