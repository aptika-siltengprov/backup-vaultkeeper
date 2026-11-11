import { mergeErrors } from '@/components/shared/field-errors'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface CronScheduleFieldField {
  name: string
  state: { value: string | null; meta: { errors: unknown[] } }
  handleBlur: () => void
  handleChange: (value: string | null) => void
}

interface CronScheduleFieldProps {
  label: string
  field: CronScheduleFieldField
  serverFieldErrors?: Record<string, string[]>
  clearServerError?: (name: string) => void
  presets?: readonly { label: string; value: string }[]
}

const DEFAULT_PRESETS = [
  { label: 'Hourly', value: '0 * * * *' },
  { label: 'Daily at 2 AM', value: '0 2 * * *' },
  { label: 'Weekly on Sunday', value: '0 2 * * 0' },
] as const

function CronScheduleField({
  label,
  field,
  serverFieldErrors,
  clearServerError,
  presets = DEFAULT_PRESETS,
}: CronScheduleFieldProps) {
  const inputId = field.name
  const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.[field.name])
  const hasErrors = errors.length > 0

  return (
    <FieldWrapper label={label} htmlFor={inputId} invalid={hasErrors} errors={errors}>
      <Input
        id={inputId}
        name={field.name}
        value={field.state.value ?? ''}
        onBlur={field.handleBlur}
        onChange={(e) => {
          field.handleChange(e.target.value || null)
          clearServerError?.(field.name)
        }}
        placeholder="0 2 * * *"
      />
      <div className="flex gap-2 mt-2">
        {presets.map((preset) => (
          <Button
            key={preset.value}
            type="button"
            variant="link"
            size="xs"
            onClick={() => {
              field.handleChange(preset.value)
              clearServerError?.(field.name)
            }}
          >
            {preset.label}
          </Button>
        ))}
      </div>
    </FieldWrapper>
  )
}

export { CronScheduleField }
export type { CronScheduleFieldField, CronScheduleFieldProps }
