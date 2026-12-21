import { mergeErrors } from '@/components/shared/field-errors'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useForm } from '@tanstack/react-form'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { createDependencyTarget, updateDependencyTarget } from '../api/dependencies-api'
import { fetchGitCredentials } from '../api/git-credentials-api'
import { dependencyTargetFormSchema } from '../schemas/dependency-schemas'
import {
  ECOSYSTEM_OPTIONS,
  type DependencyEcosystem,
  type DependencySourceType,
  type DependencyTarget,
} from '../types/dependency-types'
import type { GitCredential } from '../types/git-credential-types'

interface DependencyTargetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: number
  target?: DependencyTarget | null
  onSaved: (saved: DependencyTarget) => void
}

function mapServerFieldErrors(
  fieldErrors?: Record<string, string[] | string>,
): Record<string, string[] | undefined> | undefined {
  if (!fieldErrors) return undefined
  const out: Record<string, string[] | undefined> = {}
  for (const [key, val] of Object.entries(fieldErrors)) {
    const messages = Array.isArray(val) ? val : [val]
    if (key === 'local_path') out.localPath = messages
    else if (key === 'repo_url') out.repoUrl = messages
    else if (key === 'git_credential_id') out.gitCredentialId = messages
    else out[key] = messages
  }
  return out
}

const NO_CREDENTIAL_VALUE = '__none__'

function DependencyTargetForm({
  projectId,
  target,
  onSaved,
  onClose,
}: {
  projectId: number
  target?: DependencyTarget | null
  onSaved: (saved: DependencyTarget) => void
  onClose: () => void
}) {
  const isEditing = Boolean(target)
  const [serverError, setServerError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<
    Record<string, string[] | undefined> | undefined
  >(undefined)
  const [credentials, setCredentials] = useState<GitCredential[]>([])

  useEffect(() => {
    const controller = new AbortController()
    fetchGitCredentials(controller.signal)
      .then((list) => setCredentials(list))
      .catch(() => {
        // Non-fatal: user can still configure public repos or local paths
      })
    return () => controller.abort()
  }, [])

  const form = useForm({
    defaultValues: {
      name: target?.name ?? '',
      sourceType: (target?.sourceType ?? 'local') as DependencySourceType,
      ecosystem: (target?.ecosystem ?? 'node') as DependencyEcosystem,
      repoUrl: target?.repoUrl ?? '',
      branch: target?.branch ?? '',
      gitCredentialId: target?.gitCredentialId ? String(target.gitCredentialId) : '',
      localPath: target?.localPath ?? '',
      subpath: target?.subpath ?? '',
    },
    validators: {
      onSubmit: dependencyTargetFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors(undefined)

      const isGit = value.sourceType === 'git'
      const parsedCredId =
        isGit && value.gitCredentialId && value.gitCredentialId !== NO_CREDENTIAL_VALUE
          ? Number(value.gitCredentialId)
          : null

      const common = {
        name: value.name,
        ecosystem: value.ecosystem,
        subpath: value.subpath || null,
      }

      const payload = isGit
        ? {
            ...common,
            sourceType: 'git' as const,
            repoUrl: value.repoUrl,
            branch: value.branch || null,
            gitCredentialId: parsedCredId,
            localPath: null,
          }
        : {
            ...common,
            ...(target && target.sourceType !== 'local' ? { sourceType: 'local' as const } : {}),
            localPath: value.localPath,
          }

      const result = target
        ? await updateDependencyTarget(target.id, payload)
        : await createDependencyTarget(projectId, payload)

      if (!result.success) {
        setServerError(result.error)
        setServerFieldErrors(mapServerFieldErrors(result.fieldErrors))
        return
      }

      toast.success(isEditing ? 'Dependency target updated' : 'Dependency target added')
      onSaved(result.data)
      onClose()
    },
  })

  return (
    <form
      className="space-y-4"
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

      <form.Field name="name">
        {(field) => {
          const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.name)
          return (
            <FieldWrapper
              label="Name"
              htmlFor="dep-target-name"
              errors={errors}
              invalid={errors.length > 0}
            >
              <Input
                id="dep-target-name"
                placeholder="Web Frontend"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </FieldWrapper>
          )
        }}
      </form.Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <form.Field name="sourceType">
          {(field) => (
            <FieldWrapper label="Source" htmlFor="dep-target-source">
              <div className="grid grid-cols-2 gap-1 rounded-md border p-1">
                <Button
                  type="button"
                  size="sm"
                  variant={field.state.value === 'local' ? 'secondary' : 'ghost'}
                  aria-pressed={field.state.value === 'local'}
                  onClick={() => field.handleChange('local')}
                >
                  Local Path
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={field.state.value === 'git' ? 'secondary' : 'ghost'}
                  aria-pressed={field.state.value === 'git'}
                  onClick={() => field.handleChange('git')}
                >
                  Git
                </Button>
              </div>
            </FieldWrapper>
          )}
        </form.Field>

        <form.Field name="ecosystem">
          {(field) => {
            const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.ecosystem)
            return (
              <FieldWrapper
                label="Ecosystem"
                htmlFor="dep-target-ecosystem"
                errors={errors}
                invalid={errors.length > 0}
              >
                <Select
                  value={field.state.value}
                  onValueChange={(value) => field.handleChange(value as DependencyEcosystem)}
                >
                  <SelectTrigger id="dep-target-ecosystem" aria-label="Ecosystem">
                    <SelectValue placeholder="Select ecosystem" />
                  </SelectTrigger>
                  <SelectContent>
                    {ECOSYSTEM_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldWrapper>
            )
          }}
        </form.Field>
      </div>

      <form.Subscribe selector={(s) => s.values.sourceType}>
        {(sourceType) =>
          sourceType === 'git' ? (
            <>
              <form.Field name="repoUrl">
                {(field) => {
                  const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.repoUrl)
                  return (
                    <FieldWrapper
                      label="Repository URL"
                      htmlFor="dep-target-repo-url"
                      errors={errors}
                      invalid={errors.length > 0}
                    >
                      <Input
                        id="dep-target-repo-url"
                        placeholder="https://github.com/org/repo.git"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                      />
                    </FieldWrapper>
                  )
                }}
              </form.Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <form.Field name="branch">
                  {(field) => {
                    const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.branch)
                    return (
                      <FieldWrapper
                        label="Branch / ref (optional)"
                        htmlFor="dep-target-branch"
                        errors={errors}
                        invalid={errors.length > 0}
                      >
                        <Input
                          id="dep-target-branch"
                          placeholder="HEAD (default branch)"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(e.target.value)}
                        />
                      </FieldWrapper>
                    )
                  }}
                </form.Field>

                <form.Field name="gitCredentialId">
                  {(field) => (
                    <FieldWrapper label="Git Credential (optional)" htmlFor="dep-target-credential">
                      <Select
                        value={field.state.value || NO_CREDENTIAL_VALUE}
                        onValueChange={(value) =>
                          field.handleChange(value === NO_CREDENTIAL_VALUE ? '' : value)
                        }
                      >
                        <SelectTrigger id="dep-target-credential" aria-label="Git Credential">
                          <SelectValue placeholder="None (public repo)" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_CREDENTIAL_VALUE}>None (public repo)</SelectItem>
                          {credentials.map((cred) => (
                            <SelectItem key={cred.id} value={String(cred.id)}>
                              {cred.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FieldWrapper>
                  )}
                </form.Field>
              </div>
            </>
          ) : (
            <form.Field name="localPath">
              {(field) => {
                const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.localPath)
                return (
                  <FieldWrapper
                    label="Local Path"
                    htmlFor="dep-target-local-path"
                    errors={errors}
                    invalid={errors.length > 0}
                  >
                    <Input
                      id="dep-target-local-path"
                      placeholder="/workspace/my-project"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                  </FieldWrapper>
                )
              }}
            </form.Field>
          )
        }
      </form.Subscribe>

      <form.Field name="subpath">
        {(field) => {
          const errors = mergeErrors(field.state.meta.errors, serverFieldErrors?.subpath)
          return (
            <FieldWrapper
              label="Subpath (optional)"
              htmlFor="dep-target-subpath"
              errors={errors}
              invalid={errors.length > 0}
            >
              <Input
                id="dep-target-subpath"
                placeholder="apps/frontend"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </FieldWrapper>
          )
        }}
      </form.Field>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(isSubmitting) => (
            <Button type="submit" disabled={isSubmitting}>
              {isEditing ? 'Save Target' : 'Add Target'}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  )
}

export function DependencyTargetDialog({
  open,
  onOpenChange,
  projectId,
  target,
  onSaved,
}: DependencyTargetDialogProps) {
  const isEditing = Boolean(target)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Dependency Target' : 'Add Dependency Target'}
          </DialogTitle>
          <DialogDescription>
            Track a Git repository or a local workspace directory for Go, PHP, or Node dependencies.
          </DialogDescription>
        </DialogHeader>

        {open && (
          <DependencyTargetForm
            key={target?.id ?? 'new'}
            projectId={projectId}
            target={target}
            onSaved={onSaved}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
