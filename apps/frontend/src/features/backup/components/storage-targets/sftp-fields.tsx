import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'
import type { SFTPFieldsProps } from './sub-component-types'

export function SftpFields({
  Field,
  mode,
  target,
  serverFieldErrors,
  clearServerError,
}: SFTPFieldsProps) {
  return (
    <>
      <Field name="sftpHost">
        {(field) => (
          <FieldWrapper
            label="Host"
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
              placeholder="sftp.example.com"
            />
          </FieldWrapper>
        )}
      </Field>

      <Field name="sftpPort">
        {(field) => (
          <FieldWrapper
            label="Port"
            htmlFor={field.name}
            invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <Input
              id={field.name}
              name={field.name}
              type="number"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => {
                field.handleChange(e.target.value)
                clearServerError(field.name)
              }}
              placeholder="22"
            />
          </FieldWrapper>
        )}
      </Field>

      <Field name="sftpUsername">
        {(field) => (
          <FieldWrapper
            label="Username"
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
              placeholder="backup-user"
            />
          </FieldWrapper>
        )}
      </Field>

      <Field name="sftpPassword">
        {(field) => (
          <FieldWrapper
            label="Password"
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
              placeholder={mode === 'edit' && target?.sftpPassword ? '••••••••' : 'Password'}
            />
          </FieldWrapper>
        )}
      </Field>

      <Field name="sftpPrivateKey">
        {(field) => (
          <FieldWrapper
            label="Private Key"
            htmlFor={field.name}
            invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <Textarea
              id={field.name}
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => {
                field.handleChange(e.target.value)
                clearServerError(field.name)
              }}
              placeholder={
                mode === 'edit' && target?.sftpPrivateKey
                  ? target.sftpPrivateKey
                  : '-----BEGIN OPENSSH PRIVATE KEY-----...'
              }
            />
          </FieldWrapper>
        )}
      </Field>

      <Field name="sftpPath">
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
              placeholder="/var/backups"
            />
          </FieldWrapper>
        )}
      </Field>
    </>
  )
}
