import { useEffect, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { z } from 'zod'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { TagInput } from '@/components/shared/tag-input'
import { mergeErrors } from '@/components/shared/field-errors'
import { createProject, updateProject } from '../api/projects-api'
import type { Project } from '../types/project'
import { ProjectLogoField } from './project-logo-field'

function suggestKey(name: string): string {
  const words = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
  if (words.length >= 2) {
    return words
      .slice(0, 6)
      .map((w) => w[0])
      .join('')
      .slice(0, 6)
  }
  return (words[0] ?? '').slice(0, 4)
}

const projectFormSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required'),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z][A-Z0-9]{1,5}$/,
      'Key must be 2–6 uppercase letters or digits starting with a letter',
    ),
  description: z.string(),
  tags: z.array(z.string()),
})

interface ProjectModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project?: Project | null
  onSuccess: (project: Project) => void
}

export function ProjectModal({ open, onOpenChange, project, onSuccess }: ProjectModalProps) {
  const isEdit = Boolean(project)
  const [keyManuallyEdited, setKeyManuallyEdited] = useState(false)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [clearLogo, setClearLogo] = useState(false)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const form = useForm({
    defaultValues: {
      name: project?.name ?? '',
      key: project?.key ?? '',
      description: project?.description ?? '',
      tags: project?.tags ?? [],
    },
    validators: { onSubmit: projectFormSchema },
    onSubmit: async ({ value }) => {
      setServerErrors({})
      setFormError(null)
      const result =
        isEdit && project
          ? await updateProject(project.id, {
              name: value.name.trim(),
              description: value.description.trim() || null,
              tags: value.tags,
              ...(logoFile ? { logo: logoFile } : clearLogo ? { clearLogo: true } : {}),
            })
          : await createProject({
              name: value.name.trim(),
              key: value.key.trim().toUpperCase(),
              description: value.description.trim() || null,
              tags: value.tags,
              ...(logoFile ? { logo: logoFile } : {}),
            })

      if (!result.success) {
        if (result.fieldErrors) setServerErrors(result.fieldErrors)
        setFormError(result.error)
        return
      }
      toast.success(isEdit ? 'Project updated' : 'Project created')
      onSuccess(result.data)
      onOpenChange(false)
    },
  })

  useEffect(() => {
    if (!open) return
    form.reset({
      name: project?.name ?? '',
      key: project?.key ?? '',
      description: project?.description ?? '',
      tags: project?.tags ?? [],
    })
  }, [open, project, form])

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setKeyManuallyEdited(false)
      setLogoFile(null)
      setLogoPreview(null)
      setClearLogo(false)
      setServerErrors({})
      setFormError(null)
    }
    onOpenChange(nextOpen)
  }

  useEffect(
    () => () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview)
    },
    [logoPreview],
  )

  const currentName = form.state.values.name
  const previewLogoPath = logoPreview ?? (clearLogo ? null : (project?.logoPath ?? null))

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Project' : 'New Project'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update project details, logo, and tags.'
              : 'Create a project for tasks and backups.'}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void form.handleSubmit()
          }}
          className="space-y-4"
        >
          <ProjectLogoField
            name={currentName}
            previewLogoPath={previewLogoPath}
            hasLogo={Boolean(logoPreview || (project?.logoPath && !clearLogo))}
            onFileChange={(file) => {
              if (logoPreview) URL.revokeObjectURL(logoPreview)
              setLogoFile(file)
              setLogoPreview(URL.createObjectURL(file))
              setClearLogo(false)
            }}
            onClear={() => {
              if (logoPreview) URL.revokeObjectURL(logoPreview)
              setLogoFile(null)
              setLogoPreview(null)
              setClearLogo(true)
            }}
          />
          <form.Field name="name">
            {(field) => (
              <FieldWrapper
                label="Name"
                htmlFor="project-name"
                errors={mergeErrors(
                  field.state.meta.errors,
                  serverErrors.name ? [serverErrors.name] : undefined,
                )}
              >
                <Input
                  id="project-name"
                  value={field.state.value}
                  onChange={(e) => {
                    const next = e.target.value
                    field.handleChange(next)
                    if (!isEdit && !keyManuallyEdited) form.setFieldValue('key', suggestKey(next))
                  }}
                  placeholder="e.g. MeeAtWork"
                  autoFocus
                />
              </FieldWrapper>
            )}
          </form.Field>
          <form.Field name="key">
            {(field) => (
              <FieldWrapper
                label="Key"
                htmlFor="project-key"
                errors={mergeErrors(
                  field.state.meta.errors,
                  serverErrors.key ? [serverErrors.key] : undefined,
                )}
              >
                <Input
                  id="project-key"
                  value={field.state.value}
                  disabled={isEdit}
                  onChange={(e) => {
                    setKeyManuallyEdited(true)
                    field.handleChange(e.target.value.toUpperCase())
                  }}
                  placeholder="e.g. MAW"
                  maxLength={6}
                />
              </FieldWrapper>
            )}
          </form.Field>
          <form.Field name="description">
            {(field) => (
              <FieldWrapper label="Description" htmlFor="project-description">
                <Textarea
                  id="project-description"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  placeholder="Short description..."
                  rows={2}
                />
              </FieldWrapper>
            )}
          </form.Field>
          <form.Field name="tags">
            {(field) => (
              <FieldWrapper label="Tags">
                <TagInput
                  value={field.state.value}
                  onChange={field.handleChange}
                  suggestionsUrl="/api/projects/tags"
                  placeholder="Add tag..."
                />
              </FieldWrapper>
            )}
          </form.Field>
          {formError && <p className="text-xs text-destructive">{formError}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.state.isSubmitting}>
              {form.state.isSubmitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Project'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
