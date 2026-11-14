/* eslint-disable @typescript-eslint/no-explicit-any */
import { Input } from '@/components/ui/input'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'
import { SECRET_MASK } from '../../schemas/monitor-form-adapter.js'
import type { UptimeMonitor } from '../../types/index.js'

export interface MonitorAuthFieldsProps {
  form: any
  serverFieldErrors: Record<string, string[]>
  isEditing: boolean
  monitor?: UptimeMonitor | null
  initialAuthType: string
}

export function MonitorAuthFields({
  form,
  serverFieldErrors,
  isEditing,
  monitor,
  initialAuthType,
}: MonitorAuthFieldsProps) {
  return (
    <div className="p-2.5 border rounded-md bg-muted/20 space-y-2">
      <form.Field name="auth_type">
        {(field: any) => (
          <FieldWrapper
            label="Authentication"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <select
              id={field.name}
              value={field.state.value}
              onChange={(e) =>
                field.handleChange(e.target.value as 'none' | 'bearer' | 'api_key' | 'basic')
              }
              className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs font-semibold"
            >
              <option value="none">None</option>
              <option value="bearer">Bearer Token</option>
              <option value="api_key">API Key</option>
              <option value="basic">Basic Auth</option>
            </select>
          </FieldWrapper>
        )}
      </form.Field>

      {isEditing && Boolean(monitor?.authConfig) && (
        <p className="text-[11px] text-muted-foreground italic">
          Leave blank to keep existing secret
        </p>
      )}

      <form.Subscribe selector={(state: any) => state.values.auth_type}>
        {(currentAuthType: string) => (
          <>
            {currentAuthType === 'bearer' && (
              <form.Field name="auth_bearer_token">
                {(field: any) => (
                  <FieldWrapper
                    label="Token"
                    htmlFor={field.name}
                    invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
                    errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                  >
                    <Input
                      id={field.name}
                      type="password"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder={
                        isEditing &&
                        Boolean(monitor?.authConfig) &&
                        currentAuthType === initialAuthType
                          ? SECRET_MASK
                          : 'Enter bearer token'
                      }
                      className="h-8 text-xs font-mono"
                    />
                  </FieldWrapper>
                )}
              </form.Field>
            )}

            {currentAuthType === 'api_key' && (
              <div className="grid grid-cols-3 gap-2">
                <form.Field name="auth_api_key_name">
                  {(field: any) => (
                    <FieldWrapper
                      label="Key Name"
                      htmlFor={field.name}
                      invalid={
                        field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                      }
                      errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                    >
                      <Input
                        id={field.name}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="X-API-Key"
                        className="h-8 text-xs"
                      />
                    </FieldWrapper>
                  )}
                </form.Field>

                <form.Field name="auth_api_key_value">
                  {(field: any) => (
                    <FieldWrapper
                      label="Key Value"
                      htmlFor={field.name}
                      invalid={
                        field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                      }
                      errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                    >
                      <Input
                        id={field.name}
                        type="password"
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder={
                          isEditing &&
                          Boolean(monitor?.authConfig) &&
                          currentAuthType === initialAuthType
                            ? SECRET_MASK
                            : 'Key secret'
                        }
                        className="h-8 text-xs font-mono"
                      />
                    </FieldWrapper>
                  )}
                </form.Field>

                <form.Field name="auth_api_key_add_to">
                  {(field: any) => (
                    <FieldWrapper
                      label="Add To"
                      htmlFor={field.name}
                      invalid={
                        field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                      }
                      errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                    >
                      <select
                        id={field.name}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value as 'header' | 'query')}
                        className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="header">Header</option>
                        <option value="query">Query Param</option>
                      </select>
                    </FieldWrapper>
                  )}
                </form.Field>
              </div>
            )}

            {currentAuthType === 'basic' && (
              <div className="grid grid-cols-2 gap-2">
                <form.Field name="auth_basic_username">
                  {(field: any) => (
                    <FieldWrapper
                      label="Username"
                      htmlFor={field.name}
                      invalid={
                        field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                      }
                      errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                    >
                      <Input
                        id={field.name}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="admin"
                        className="h-8 text-xs"
                      />
                    </FieldWrapper>
                  )}
                </form.Field>

                <form.Field name="auth_basic_password">
                  {(field: any) => (
                    <FieldWrapper
                      label="Password"
                      htmlFor={field.name}
                      invalid={
                        field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                      }
                      errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                    >
                      <Input
                        id={field.name}
                        type="password"
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder={
                          isEditing &&
                          Boolean(monitor?.authConfig) &&
                          currentAuthType === initialAuthType
                            ? SECRET_MASK
                            : 'Password'
                        }
                        className="h-8 text-xs font-mono"
                      />
                    </FieldWrapper>
                  )}
                </form.Field>
              </div>
            )}
          </>
        )}
      </form.Subscribe>
    </div>
  )
}
