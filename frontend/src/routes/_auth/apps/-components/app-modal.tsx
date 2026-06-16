import * as React from 'react'
import { z } from 'zod'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import type { App } from '@/types'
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

const appFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must not exceed 100 characters'),
  url: z.string().trim().min(1, 'URL is required').url('Invalid URL format'),
  description: z.string().max(500, 'Description must not exceed 500 characters'),
  status: z.enum(['active', 'inactive']),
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

interface AppFormProps {
  mode: 'create' | 'edit'
  app?: App
  onSuccess: () => void
}

function AppForm({ mode, app, onSuccess }: AppFormProps) {
  const router = useRouter()
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const form = useForm({
    defaultValues: {
      name: app?.name ?? '',
      url: app?.url ?? '',
      description: app?.description ?? '',
      status: app?.status ?? 'active',
    },
    validators: {
      onChange: appFormSchema,
    },
    onSubmit: async ({ value }) => {
      setIsSubmitting(true)
      setServerError(null)
      try {
        const url = mode === 'create' ? '/api/apps' : `/api/apps/${app?.id}`
        const method = mode === 'create' ? 'POST' : 'PUT'
        const response = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(value),
        })

        if (!response.ok) {
          const errData = (await response.json()) as { message?: string }
          throw new Error(errData.message || 'Something went wrong')
        }

        await router.invalidate()
        onSuccess()
      } catch (err: unknown) {
        setServerError(err instanceof Error ? err.message : 'An error occurred')
      } finally {
        setIsSubmitting(false)
      }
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
      {serverError ? (
        <div role="alert" className="text-xs font-normal text-destructive bg-destructive/10 p-2.5">
          {serverError}
        </div>
      ) : null}

      <form.Field
        name="name"
        children={(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
            <FieldLabel htmlFor={field.name}>Name</FieldLabel>
            <FieldContent>
              <Input
                id={field.name}
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="My Awesome App"
              />
            </FieldContent>
            <FieldError errors={getFieldErrors(field.state.meta.errors)} />
          </Field>
        )}
      />

      <form.Field
        name="url"
        children={(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
            <FieldLabel htmlFor={field.name}>URL</FieldLabel>
            <FieldContent>
              <Input
                id={field.name}
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="https://example.com"
              />
            </FieldContent>
            <FieldError errors={getFieldErrors(field.state.meta.errors)} />
          </Field>
        )}
      />

      <form.Field
        name="description"
        children={(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
            <FieldLabel htmlFor={field.name}>Description</FieldLabel>
            <FieldContent>
              <Textarea
                id={field.name}
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="App description..."
              />
            </FieldContent>
            <FieldError errors={getFieldErrors(field.state.meta.errors)} />
          </Field>
        )}
      />

      <form.Field
        name="status"
        children={(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
            <FieldLabel htmlFor={field.name}>Status</FieldLabel>
            <FieldContent>
              <Select
                value={field.state.value}
                onValueChange={(val: 'active' | 'inactive') => field.handleChange(val)}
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
            <FieldError errors={getFieldErrors(field.state.meta.errors)} />
          </Field>
        )}
      />

      <DialogFooter className="pt-2 gap-2 sm:gap-0">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : 'Save App'}
        </Button>
      </DialogFooter>
    </form>
  )
}

interface AppModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create' | 'edit'
  app?: App
}

export function AppModal({ isOpen, onOpenChange, mode, app }: AppModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Add App' : 'Edit App'}</DialogTitle>
        </DialogHeader>
        <AppForm
          key={`${mode}-${app?.id ?? 'new'}`}
          mode={mode}
          app={app}
          onSuccess={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
