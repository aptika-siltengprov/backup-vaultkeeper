import { mergeErrors } from '@/components/shared/field-errors'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useForm } from '@tanstack/react-form'
import { useState } from 'react'
import { toast } from 'sonner'
import { createGitCredential, updateGitCredential } from '../api/git-credentials-api'
import {
  createGitCredentialFormSchema,
  updateGitCredentialFormSchema,
} from '../schemas/git-credential-schemas'
import type { GitCredential } from '../types/git-credential-types'

interface GitCredentialFormProps {
  credential?: GitCredential | null
  onSaved: (saved: GitCredential) => void
  onCancel: () => void
}

export function GitCredentialForm({ credential, onSaved, onCancel }: GitCredentialFormProps) {
  const isEditing = Boolean(credential)
  const [serverError, setServerError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<
    Record<string, string[] | undefined> | undefined
  >(undefined)

  const form = useForm({
    defaultValues: {
      label: credential?.label ?? '',
      allowedOrigin: credential?.allowedOrigin ?? '',
      username: credential?.username ?? '',
      token: '',
    },
    validators: {
      onSubmit: isEditing ? updateGitCredentialFormSchema : createGitCredentialFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors(undefined)

      const result = credential
        ? await updateGitCredential(credential.id, {
            label: value.label,
            allowedOrigin: value.allowedOrigin,
            username: value.username || null,
            token: value.token || undefined,
          })
        : await createGitCredential({
            label: value.label,
            allowedOrigin: value.allowedOrigin,
            username: value.username || null,
            token: value.token,
          })

      if (!result.success) {
        setServerError(result.error)
        if (result.fieldErrors) {
          const normalized: Record<string, string[] | undefined> = {}
          for (const [k, v] of Object.entries(result.fieldErrors)) {
            normalized[k] = Array.isArray(v) ? v : [v]
          }
          setServerFieldErrors(normalized)
        }
        return
      }

      toast.success(isEditing ? 'Git credential updated' : 'Git credential saved')
      onSaved(result.data)
    },
  })

  return (
    <form
      className="space-y-4 rounded-lg border border-border bg-muted/20 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
    >
      {serverError && (
        <p role="alert" className="text-xs text-destructive">
          {serverError}
        </p>
      )}

      <form.Field name="label">
        {(field) => {
          const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.label)
          return (
            <FieldWrapper
              label="Label"
              htmlFor="git-cred-label"
              errors={errors}
              invalid={errors.length > 0}
            >
              <Input
                id="git-cred-label"
                placeholder="GitHub Personal"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </FieldWrapper>
          )
        }}
      </form.Field>

      <form.Field name="allowedOrigin">
        {(field) => {
          const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.allowed_origin)
          return (
            <FieldWrapper
              label="Allowed Origin"
              htmlFor="git-cred-allowed-origin"
              errors={errors}
              invalid={errors.length > 0}
            >
              <Input
                id="git-cred-allowed-origin"
                placeholder="https://github.com"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Enter a hostname (e.g. github.com or git.internal:8443) or HTTPS origin; bare
                hostnames are normalized to https://&lt;host&gt;[:port].
              </p>
            </FieldWrapper>
          )
        }}
      </form.Field>

      <form.Field name="username">
        {(field) => {
          const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.username)
          return (
            <FieldWrapper
              label="Username (optional)"
              htmlFor="git-cred-username"
              errors={errors}
              invalid={errors.length > 0}
            >
              <Input
                id="git-cred-username"
                placeholder="x-access-token"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </FieldWrapper>
          )
        }}
      </form.Field>

      <form.Field name="token">
        {(field) => {
          const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.token)
          return (
            <FieldWrapper
              label={isEditing ? 'New Access Token (optional)' : 'Access Token'}
              htmlFor="git-cred-token"
              errors={errors}
              invalid={errors.length > 0}
            >
              <Input
                id="git-cred-token"
                type="password"
                autoComplete="off"
                placeholder={isEditing ? 'Leave blank to keep current token' : 'ghp_...'}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </FieldWrapper>
          )
        }}
      </form.Field>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(isSubmitting) => (
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isEditing ? 'Save Changes' : 'Save Credential'}
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  )
}
