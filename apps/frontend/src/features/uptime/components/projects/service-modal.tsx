// Cohesive service create/edit modal form with TanStack Form bindings (exception per splitting-rubric.md)
import { mergeErrors } from '@/components/shared/field-errors'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { createUptimeService } from '@/services/create-uptime-service'
import { updateUptimeService } from '@/services/update-uptime-service'
import type { UptimeService } from '@/types/uptime'
import { RiLoader2Line } from '@remixicon/react'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

export const serviceFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  description: z.string().max(500, 'Description must be at most 500 characters'),
})

interface ServiceModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: number
  service?: UptimeService | null
  onSuccess?: () => void
}

interface ServiceFormProps {
  projectId: number
  service?: UptimeService | null
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

function ServiceForm({ projectId, service, onOpenChange, onSuccess }: ServiceFormProps) {
  const router = useRouter()
  const isEditing = Boolean(service)
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const form = useForm({
    defaultValues: {
      name: service?.name ?? '',
      description: service?.description ?? '',
    },
    validators: {
      onChange: serviceFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})
      setIsSubmitting(true)

      try {
        const payload = {
          name: value.name.trim(),
          description: value.description?.trim() ? value.description.trim() : null,
        }

        const result =
          isEditing && service
            ? await updateUptimeService(service.id, payload)
            : await createUptimeService(projectId, payload)

        if (!result.success) {
          if (result.fieldErrors) {
            setServerFieldErrors(result.fieldErrors)
          }
          setServerError(result.error ?? 'Failed to save service')
          setIsSubmitting(false)
          return
        }

        toast.success(isEditing ? 'Service updated successfully' : 'Service created successfully')
        await router.invalidate()
        onSuccess?.()
        onOpenChange(false)
      } catch (err) {
        setServerError((err as Error).message || 'Unexpected error')
      } finally {
        setIsSubmitting(false)
      }
    },
  })

  function clearServerError(fieldName: string) {
    if (serverFieldErrors[fieldName]) {
      setServerFieldErrors((prev) => {
        const copy = { ...prev }
        delete copy[fieldName]
        return copy
      })
    }
  }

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
          <FieldWrapper
            label="Service Name"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || Boolean(serverFieldErrors[field.name])}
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
              placeholder="e.g. Auth Gateway"
              disabled={isSubmitting}
            />
          </FieldWrapper>
        )}
      />

      <form.Field
        name="description"
        children={(field) => (
          <FieldWrapper
            label="Description"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || Boolean(serverFieldErrors[field.name])}
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <Textarea
              id={field.name}
              name={field.name}
              value={field.state.value ?? ''}
              onBlur={field.handleBlur}
              onChange={(e) => {
                field.handleChange(e.target.value)
                clearServerError(field.name)
              }}
              placeholder="Optional description of this service"
              rows={3}
              disabled={isSubmitting}
            />
          </FieldWrapper>
        )}
      />

      <DialogFooter className="gap-2 sm:gap-0">
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={isSubmitting}>
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <RiLoader2Line className="animate-spin mr-1.5 size-4" />
              Saving...
            </>
          ) : isEditing ? (
            'Save Changes'
          ) : (
            'Create Service'
          )}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function ServiceModal({
  open,
  onOpenChange,
  projectId,
  service,
  onSuccess,
}: ServiceModalProps) {
  const isEditing = Boolean(service)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Service' : 'Create Service'}</DialogTitle>
        </DialogHeader>

        {open ? (
          <ServiceForm
            key={service?.id ?? 'new'}
            projectId={projectId}
            service={service}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
