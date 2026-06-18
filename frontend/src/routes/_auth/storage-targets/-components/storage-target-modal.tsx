import * as React from 'react'
import { z } from 'zod'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import { createStorageTarget } from '@/services/create-storage-target'
import { updateStorageTarget } from '@/services/update-storage-target'
import type { StorageTarget } from '@/types'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Field, FieldLabel, FieldError, FieldContent } from '@/components/ui/field'

function createStorageTargetFormSchema(mode: 'create' | 'edit') {
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(1, 'Name is required')
        .max(100, 'Name must not exceed 100 characters'),
      description: z.string().max(500, 'Description must not exceed 500 characters'),
      status: z.enum(['active', 'inactive']),
      type: z.enum(['local', 's3', 'sftp']),
      localPath: z.string().trim(),
      s3Endpoint: z.string().trim(),
      s3Region: z.string().trim(),
      s3Bucket: z.string().trim(),
      s3AccessKey: z.string().trim(),
      s3SecretKey: z.string().trim(),
      s3Path: z.string().trim(),
      sftpHost: z.string().trim(),
      sftpPort: z.union([z.number(), z.string()]),
      sftpUsername: z.string().trim(),
      sftpPrivateKey: z.string().trim(),
      sftpPath: z.string().trim(),
    })
    .superRefine((data, ctx) => {
      if (data.type === 'local') {
        if (!data.localPath || data.localPath.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Path is required',
            path: ['localPath'],
          })
        }
      } else if (data.type === 's3') {
        if (!data.s3Endpoint || data.s3Endpoint.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Endpoint is required',
            path: ['s3Endpoint'],
          })
        } else {
          try {
            new URL(data.s3Endpoint)
          } catch {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Endpoint must be a valid URL',
              path: ['s3Endpoint'],
            })
          }
        }

        if (!data.s3Bucket || data.s3Bucket.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Bucket is required',
            path: ['s3Bucket'],
          })
        }

        if (mode === 'create') {
          if (!data.s3AccessKey || data.s3AccessKey.trim() === '') {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Access Key is required',
              path: ['s3AccessKey'],
            })
          }

          if (!data.s3SecretKey || data.s3SecretKey.trim() === '') {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Secret Key is required',
              path: ['s3SecretKey'],
            })
          }
        }
      } else if (data.type === 'sftp') {
        if (!data.sftpHost || data.sftpHost.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Host is required',
            path: ['sftpHost'],
          })
        }

        if (data.sftpPort === undefined || data.sftpPort === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Port is required',
            path: ['sftpPort'],
          })
        } else {
          const num = Number(data.sftpPort)
          if (isNaN(num) || num < 1 || num > 65535 || !Number.isInteger(num)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Port must be a valid integer between 1 and 65535',
              path: ['sftpPort'],
            })
          }
        }

        if (!data.sftpUsername || data.sftpUsername.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Username is required',
            path: ['sftpUsername'],
          })
        }

        if (mode === 'create') {
          if (!data.sftpPrivateKey || data.sftpPrivateKey.trim() === '') {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Private Key is required',
              path: ['sftpPrivateKey'],
            })
          }
        }

        if (!data.sftpPath || data.sftpPath.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Path is required',
            path: ['sftpPath'],
          })
        }
      }
    })
}

function getFieldErrors(errors: unknown[]) {
  return errors.map((err) => {
    if (typeof err === 'string') return { message: err }
    if (err && typeof err === 'object' && 'message' in err) {
      return { message: String((err as { message?: unknown }).message ?? err) }
    }
    return { message: String(err) }
  })
}

interface StorageTargetFormProps {
  mode: 'create' | 'edit'
  target?: StorageTarget
  onSuccess: () => void
}

function StorageTargetForm({ mode, target, onSuccess }: StorageTargetFormProps) {
  const router = useRouter()
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const [selectedType, setSelectedType] = React.useState<'local' | 's3' | 'sftp'>(
    target?.type ?? 'local',
  )
  const abortControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  function clearServerError(fieldName: string) {
    if (serverFieldErrors[fieldName]) {
      setServerFieldErrors((prev) => {
        const copy = { ...prev }
        delete copy[fieldName]
        return copy
      })
    }
  }

  const form = useForm({
    defaultValues: {
      name: target?.name ?? '',
      description: target?.description ?? '',
      status: (target?.status ?? 'active') as 'active' | 'inactive',
      type: (target?.type ?? 'local') as 'local' | 's3' | 'sftp',
      localPath: target?.localPath ?? '',
      s3Endpoint: target?.s3Endpoint ?? '',
      s3Region: target?.s3Region ?? '',
      s3Bucket: target?.s3Bucket ?? '',
      s3AccessKey: '',
      s3SecretKey: '',
      s3Path: target?.s3Path ?? '',
      sftpHost: target?.sftpHost ?? '',
      sftpPort: (target?.sftpPort ?? 22) as string | number,
      sftpUsername: target?.sftpUsername ?? '',
      sftpPrivateKey: '',
      sftpPath: target?.sftpPath ?? '',
    },
    validators: {
      onChange: createStorageTargetFormSchema(mode),
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})

      abortControllerRef.current = new AbortController()

      let finalPort: number | undefined = undefined
      if (value.type === 'sftp' && value.sftpPort !== undefined && value.sftpPort !== '') {
        finalPort = Number(value.sftpPort)
      }

      const input = { ...value, sftpPort: finalPort }

      const result =
        mode === 'create'
          ? await createStorageTarget({
              values: input,
              signal: abortControllerRef.current.signal,
            })
          : await updateStorageTarget({
              id: target!.id,
              values: input,
              signal: abortControllerRef.current.signal,
            })
      abortControllerRef.current = null

      if (!result.success) {
        setServerError(result.error)
        if (result.fieldErrors) {
          setServerFieldErrors(result.fieldErrors)
        }
        return
      }

      await router.invalidate()
      onSuccess()
    },
  })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        form.handleSubmit()
      }}
      className="space-y-4"
    >
      {serverError && Object.keys(serverFieldErrors).length === 0 ? (
        <div role="alert" className="text-xs font-normal text-destructive bg-destructive/10 p-2.5">
          {serverError}
        </div>
      ) : null}

      <form.Field
        name="type"
        children={(field) => (
          <Field
            data-invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
          >
            <FieldLabel htmlFor={field.name}>Type</FieldLabel>
            <FieldContent>
              <Select
                value={field.state.value}
                onValueChange={(val: 'local' | 's3' | 'sftp') => {
                  field.handleChange(val)
                  setSelectedType(val)
                  clearServerError(field.name)

                  // Reset other fields on type change
                  form.setFieldValue('localPath', '')
                  form.setFieldValue('s3Endpoint', '')
                  form.setFieldValue('s3Region', '')
                  form.setFieldValue('s3Bucket', '')
                  form.setFieldValue('s3AccessKey', '')
                  form.setFieldValue('s3SecretKey', '')
                  form.setFieldValue('s3Path', '')
                  form.setFieldValue('sftpHost', '')
                  form.setFieldValue('sftpPort', 22)
                  form.setFieldValue('sftpUsername', '')
                  form.setFieldValue('sftpPrivateKey', '')
                  form.setFieldValue('sftpPath', '')
                }}
              >
                <SelectTrigger className="w-full" aria-label="Type" disabled={mode === 'edit'}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="local">Local</SelectItem>
                  <SelectItem value="s3">S3</SelectItem>
                  <SelectItem value="sftp">SFTP</SelectItem>
                </SelectContent>
              </Select>
            </FieldContent>
            <FieldError
              errors={[
                ...getFieldErrors(field.state.meta.errors),
                ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
              ]}
            />
          </Field>
        )}
      />

      <form.Field
        name="name"
        children={(field) => (
          <Field
            data-invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
          >
            <FieldLabel htmlFor={field.name}>Name</FieldLabel>
            <FieldContent>
              <Input
                id={field.name}
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                  clearServerError(field.name)
                }}
                placeholder="Local Storage Target"
              />
            </FieldContent>
            <FieldError
              errors={[
                ...getFieldErrors(field.state.meta.errors),
                ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
              ]}
            />
          </Field>
        )}
      />

      <form.Field
        name="description"
        children={(field) => (
          <Field
            data-invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
          >
            <FieldLabel htmlFor={field.name}>Description</FieldLabel>
            <FieldContent>
              <Textarea
                id={field.name}
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                  clearServerError(field.name)
                }}
                placeholder="Target description..."
              />
            </FieldContent>
            <FieldError
              errors={[
                ...getFieldErrors(field.state.meta.errors),
                ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
              ]}
            />
          </Field>
        )}
      />

      <form.Field
        name="status"
        children={(field) => (
          <Field
            data-invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
          >
            <FieldLabel htmlFor={field.name}>Status</FieldLabel>
            <FieldContent>
              <Select
                value={field.state.value}
                onValueChange={(val: 'active' | 'inactive') => {
                  field.handleChange(val)
                  clearServerError(field.name)
                }}
              >
                <SelectTrigger className="w-full" aria-label="Status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </FieldContent>
            <FieldError
              errors={[
                ...getFieldErrors(field.state.meta.errors),
                ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
              ]}
            />
          </Field>
        )}
      />

      {selectedType === 'local' && (
        <form.Field
          name="localPath"
          children={(field) => (
            <Field
              data-invalid={
                field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
              }
            >
              <FieldLabel htmlFor={field.name}>Path</FieldLabel>
              <FieldContent>
                <Input
                  id={field.name}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    field.handleChange(e.target.value)
                    clearServerError(field.name)
                  }}
                  placeholder="/mnt/backups"
                />
              </FieldContent>
              <FieldError
                errors={[
                  ...getFieldErrors(field.state.meta.errors),
                  ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                ]}
              />
            </Field>
          )}
        />
      )}

      {selectedType === 's3' && (
        <>
          <form.Field
            name="s3Endpoint"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Endpoint</FieldLabel>
                <FieldContent>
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
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />

          <form.Field
            name="s3Region"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Region</FieldLabel>
                <FieldContent>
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
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />

          <form.Field
            name="s3Bucket"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Bucket</FieldLabel>
                <FieldContent>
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
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />

          <form.Field
            name="s3AccessKey"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Access Key</FieldLabel>
                <FieldContent>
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
                    placeholder={
                      mode === 'edit' && target?.s3AccessKey ? target.s3AccessKey : 'AKIA...'
                    }
                  />
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />

          <form.Field
            name="s3SecretKey"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Secret Key</FieldLabel>
                <FieldContent>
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
                    placeholder={
                      mode === 'edit' && target?.s3SecretKey ? target.s3SecretKey : '••••••••'
                    }
                  />
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />

          <form.Field
            name="s3Path"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Path</FieldLabel>
                <FieldContent>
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
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />
        </>
      )}

      {selectedType === 'sftp' && (
        <>
          <form.Field
            name="sftpHost"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Host</FieldLabel>
                <FieldContent>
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
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />

          <form.Field
            name="sftpPort"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Port</FieldLabel>
                <FieldContent>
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
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />

          <form.Field
            name="sftpUsername"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Username</FieldLabel>
                <FieldContent>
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
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />

          <form.Field
            name="sftpPrivateKey"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Private Key</FieldLabel>
                <FieldContent>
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
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />

          <form.Field
            name="sftpPath"
            children={(field) => (
              <Field
                data-invalid={
                  field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
                }
              >
                <FieldLabel htmlFor={field.name}>Path</FieldLabel>
                <FieldContent>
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
                </FieldContent>
                <FieldError
                  errors={[
                    ...getFieldErrors(field.state.meta.errors),
                    ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
                  ]}
                />
              </Field>
            )}
          />
        </>
      )}

      <DialogFooter className="pt-2 gap-2 sm:gap-0">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={form.state.isSubmitting}>
          {form.state.isSubmitting ? 'Saving...' : 'Save Target'}
        </Button>
      </DialogFooter>
    </form>
  )
}

interface StorageTargetModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create' | 'edit'
  target?: StorageTarget
}

export function StorageTargetModal({
  isOpen,
  onOpenChange,
  mode,
  target,
}: StorageTargetModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Add Target' : 'Edit Target'}</DialogTitle>
        </DialogHeader>
        <StorageTargetForm
          key={`${mode}-${target?.id ?? 'new'}`}
          mode={mode}
          target={target}
          onSuccess={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
