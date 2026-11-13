// Cohesive project create/edit modal form with TanStack Form bindings (exception per splitting-rubric.md)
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
import { createUptimeProject } from '@/services/create-uptime-project'
import { updateUptimeProject } from '@/services/update-uptime-project'
import type { UptimeProject } from '@/types/uptime'
import { RiLoader2Line } from '@remixicon/react'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

export const projectFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required')
    .max(100, 'Slug must be at most 100 characters')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens'),
  description: z.string().max(500, 'Description must be at most 500 characters'),
})

interface ProjectModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project?: UptimeProject | null
  onSuccess?: () => void
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

interface ProjectFormProps {
  project?: UptimeProject | null
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

function ProjectForm({ project, onOpenChange, onSuccess }: ProjectFormProps) {
  const router = useRouter()
  const isEditing = Boolean(project)
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [slugManuallyEdited, setSlugManuallyEdited] = React.useState(false)

  const form = useForm({
    defaultValues: {
      name: project?.name ?? '',
      slug: project?.slug ?? '',
      description: project?.description ?? '',
    },
    validators: {
      onChange: projectFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})
      setIsSubmitting(true)

      try {
        const payload = {
          name: value.name.trim(),
          slug: value.slug.trim(),
          description: value.description?.trim() ? value.description.trim() : null,
        }

        const result =
          isEditing && project
            ? await updateUptimeProject(project.id, payload)
            : await createUptimeProject(payload)

        if (!result.success) {
          if (result.fieldErrors) {
            setServerFieldErrors(result.fieldErrors)
          }
          setServerError(result.error ?? 'Failed to save project')
          setIsSubmitting(false)
          return
        }

        toast.success(isEditing ? 'Project updated successfully' : 'Project created successfully')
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
            label="Project Name"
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
                const nextName = e.target.value
                field.handleChange(nextName)
                clearServerError(field.name)
                if (!isEditing && !slugManuallyEdited) {
                  form.setFieldValue('slug', slugify(nextName))
                  clearServerError('slug')
                }
              }}
              placeholder="e.g. Core Platform"
              disabled={isSubmitting}
            />
          </FieldWrapper>
        )}
      />

      <form.Field
        name="slug"
        children={(field) => (
          <FieldWrapper
            label="Slug"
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
                setSlugManuallyEdited(true)
                field.handleChange(e.target.value)
                clearServerError(field.name)
              }}
              placeholder="e.g. core-platform"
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
              placeholder="Optional description of this project"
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
            'Create Project'
          )}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function ProjectModal({ open, onOpenChange, project, onSuccess }: ProjectModalProps) {
  const isEditing = Boolean(project)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Project' : 'Create Project'}</DialogTitle>
        </DialogHeader>

        {open ? (
          <ProjectForm
            key={project?.id ?? 'new'}
            project={project}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
