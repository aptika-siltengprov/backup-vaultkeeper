/* eslint-disable @typescript-eslint/no-explicit-any */
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'

export interface HttpFieldsProps {
  form: any
  serverFieldErrors: Record<string, string[]>
}

export function HttpFields({ form, serverFieldErrors }: HttpFieldsProps) {
  return (
    <div className="space-y-3 pt-2 border-t">
      <div className="grid grid-cols-2 gap-3">
        <form.Field name="http_method">
          {(field: any) => (
            <FieldWrapper
              label="HTTP Method"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <select
                id={field.name}
                value={field.state.value}
                onChange={(e) =>
                  field.handleChange(
                    e.target.value as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD',
                  )
                }
                className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
                <option value="HEAD">HEAD</option>
              </select>
            </FieldWrapper>
          )}
        </form.Field>

        <form.Field name="http_accepted_status_codes">
          {(field: any) => (
            <FieldWrapper
              label="Accepted Status Codes"
              htmlFor={field.name}
              invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
              errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
            >
              <Input
                id={field.name}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="200-299, 301, 302"
                className="h-8 text-xs font-mono"
              />
            </FieldWrapper>
          )}
        </form.Field>
      </div>

      <form.Field name="http_headers">
        {(field: any) => (
          <FieldWrapper
            label="Custom Headers (JSON)"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <Textarea
              id={field.name}
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              placeholder={`{\n  "X-Custom-Header": "value"\n}`}
              className="font-mono text-xs h-16"
            />
          </FieldWrapper>
        )}
      </form.Field>

      <div className="flex flex-wrap items-center gap-4 pt-1">
        <form.Field name="http_follow_redirects">
          {(field: any) => (
            <div className="flex items-center space-x-2">
              <Checkbox
                id={field.name}
                checked={field.state.value}
                onCheckedChange={(val) => field.handleChange(Boolean(val))}
              />
              <Label htmlFor={field.name} className="text-[11px] cursor-pointer">
                Follow Redirects
              </Label>
            </div>
          )}
        </form.Field>

        <form.Field name="http_verify_tls">
          {(field: any) => (
            <div className="flex items-center space-x-2">
              <Checkbox
                id={field.name}
                checked={field.state.value}
                onCheckedChange={(val) => field.handleChange(Boolean(val))}
              />
              <Label htmlFor={field.name} className="text-[11px] cursor-pointer">
                Verify TLS
              </Label>
            </div>
          )}
        </form.Field>

        <form.Subscribe selector={(state: any) => state.values.http_follow_redirects}>
          {(followRedirects: boolean) =>
            followRedirects ? (
              <form.Field name="http_max_redirects">
                {(field: any) => (
                  <div className="flex items-center space-x-1.5 ml-auto">
                    <Label htmlFor={field.name} className="text-[11px]">
                      Max:
                    </Label>
                    <Input
                      id={field.name}
                      type="number"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(Number(e.target.value))}
                      className="h-7 w-16 text-xs font-mono"
                    />
                  </div>
                )}
              </form.Field>
            ) : null
          }
        </form.Subscribe>
      </div>

      <form.Subscribe selector={(state: any) => state.values.http_method}>
        {(method: string) =>
          method !== 'GET' && method !== 'HEAD' ? (
            <div className="space-y-2">
              <form.Field name="http_body_type">
                {(field: any) => (
                  <FieldWrapper
                    label="Body Type"
                    htmlFor={field.name}
                    invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
                    errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                  >
                    <select
                      id={field.name}
                      value={field.state.value}
                      onChange={(e) =>
                        field.handleChange(e.target.value as 'none' | 'json' | 'raw')
                      }
                      className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                    >
                      <option value="none">None</option>
                      <option value="json">JSON</option>
                      <option value="raw">Raw</option>
                    </select>
                  </FieldWrapper>
                )}
              </form.Field>

              <form.Subscribe selector={(state: any) => state.values.http_body_type}>
                {(bodyType: string) =>
                  bodyType !== 'none' ? (
                    <form.Field name="http_body">
                      {(field: any) => (
                        <FieldWrapper
                          label="Request Body"
                          htmlFor={field.name}
                          invalid={
                            field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                          }
                          errors={mergeErrors(
                            field.state.meta.errors,
                            serverFieldErrors[field.name],
                          )}
                        >
                          <Textarea
                            id={field.name}
                            value={field.state.value}
                            onChange={(e) => field.handleChange(e.target.value)}
                            placeholder={`{\n  "check": "ping"\n}`}
                            className="font-mono text-xs h-20"
                          />
                        </FieldWrapper>
                      )}
                    </form.Field>
                  ) : null
                }
              </form.Subscribe>
            </div>
          ) : null
        }
      </form.Subscribe>
    </div>
  )
}
