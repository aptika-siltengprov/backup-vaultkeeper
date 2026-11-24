import { Input } from '@/components/ui/input'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'
import type { S3FieldsProps } from './sub-component-types'

export function S3Fields({
  Field,
  mode,
  target,
  serverFieldErrors,
  clearServerError,
}: S3FieldsProps) {
  return (
    <>
      <Field name="s3Endpoint">
        {(field) => (
          <FieldWrapper
            label="Endpoint"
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
              placeholder="https://s3.amazonaws.com"
            />
          </FieldWrapper>
        )}
      </Field>

      <Field name="s3PublicEndpoint">
        {(field) => (
          <FieldWrapper
            label="Public Endpoint"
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
              placeholder="https://s3.public.example.com"
            />
            <p className="text-xs text-muted-foreground">
              Optional external URL used for presigned Upload Grants. Must not sit behind a
              path-rewriting proxy that breaks SigV4 signatures.
            </p>
          </FieldWrapper>
        )}
      </Field>

      <Field name="s3Region">
        {(field) => (
          <FieldWrapper
            label="Region"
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
              placeholder="us-east-1"
            />
          </FieldWrapper>
        )}
      </Field>

      <Field name="s3Bucket">
        {(field) => (
          <FieldWrapper
            label="Bucket"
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
              placeholder="my-bucket"
            />
          </FieldWrapper>
        )}
      </Field>

      <Field name="s3AccessKey">
        {(field) => (
          <FieldWrapper
            label="Access Key"
            htmlFor={field.name}
            invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <Input
              id={field.name}
              name={field.name}
              type="password"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => {
                field.handleChange(e.target.value)
                clearServerError(field.name)
              }}
              placeholder={mode === 'edit' && target?.s3AccessKey ? target.s3AccessKey : 'AKIA...'}
            />
          </FieldWrapper>
        )}
      </Field>

      <Field name="s3SecretKey">
        {(field) => (
          <FieldWrapper
            label="Secret Key"
            htmlFor={field.name}
            invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <Input
              id={field.name}
              name={field.name}
              type="password"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => {
                field.handleChange(e.target.value)
                clearServerError(field.name)
              }}
              placeholder={mode === 'edit' && target?.s3SecretKey ? target.s3SecretKey : '••••••••'}
            />
          </FieldWrapper>
        )}
      </Field>

      <Field name="s3Path">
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
              placeholder="backups"
            />
          </FieldWrapper>
        )}
      </Field>
    </>
  )
}
