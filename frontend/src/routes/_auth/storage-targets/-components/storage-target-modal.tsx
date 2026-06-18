import * as React from 'react'
import { z } from 'zod'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import { createStorageTarget } from '@/services/create-storage-target'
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

const storageTargetFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must not exceed 100 characters'),
  description: z.string().max(500, 'Description must not exceed 500 characters'),
  status: z.enum(['active', 'inactive']),
  localPath: z.string().trim().min(1, 'Path is required'),
})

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
  mode: 'create'
  onSuccess: () => void
}

function StorageTargetForm({ mode, onSuccess }: StorageTargetFormProps) {
  const router = useRouter()
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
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
      name: '',
      description: '',
      status: 'active' as 'active' | 'inactive',
      localPath: '',
    },
    validators: {
      onChange: storageTargetFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})

      abortControllerRef.current = new AbortController()
      const result = await createStorageTarget({
        values: {
          ...value,
          type: 'local',
        },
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
                <SelectTrigger className="w-full">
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

      <DialogFooter className="pt-2 gap-2 sm:gap-0">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={form.state.isSubmitting}>
          {form.state.isSubmitting
            ? 'Saving...'
            : mode === 'create'
              ? 'Save Target'
              : 'Save Target'}
        </Button>
      </DialogFooter>
    </form>
  )
}

interface StorageTargetModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create'
}

export function StorageTargetModal({ isOpen, onOpenChange, mode }: StorageTargetModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Add Target' : 'Edit Target'}</DialogTitle>
        </DialogHeader>
        <StorageTargetForm key={`${mode}-new`} mode={mode} onSuccess={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}
