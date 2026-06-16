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
import { TagInput } from '@/components/shared/tag-input'

const MAX_FILE_SIZE = 500 * 1024

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
])

const appFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must not exceed 100 characters'),
  url: z.string().trim().min(1, 'URL is required').url('Invalid URL format'),
  description: z.string().max(500, 'Description must not exceed 500 characters'),
  status: z.enum(['active', 'inactive']),
  tags: z.array(z.string().min(1).max(30)),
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
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [fileError, setFileError] = React.useState<string | null>(null)
  const [currentName, setCurrentName] = React.useState(app?.name ?? '')
  const [objectUrl, setObjectUrl] = React.useState<string | null>(null)
  const [logoCleared, setLogoCleared] = React.useState(false)
  const objectUrlRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
      }
    }
  }, [])

  const identiconUrl = `https://api.dicebear.com/10.x/identicon/svg?backgroundColor=ffffff&seed=${encodeURIComponent(currentName || '')}`
  const previewSrc =
    objectUrl ??
    (mode === 'edit' && app?.logoPath && !logoCleared ? `/${app.logoPath}` : identiconUrl)

  const form = useForm({
    defaultValues: {
      name: app?.name ?? '',
      url: app?.url ?? '',
      description: app?.description ?? '',
      status: app?.status ?? 'active',
      tags: app?.tags ?? [],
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

        const hasFile = selectedFile instanceof File
        const headers: Record<string, string> = {}
        let body: BodyInit

        if (hasFile || logoCleared) {
          const formData = new FormData()
          if (hasFile) formData.append('logo', selectedFile)
          if (logoCleared) formData.append('clearLogo', 'true')
          formData.append('name', value.name)
          formData.append('url', value.url)
          if (value.description) formData.append('description', value.description)
          formData.append('status', value.status)
          formData.append('tags', JSON.stringify(value.tags))
          body = formData
        } else {
          headers['Content-Type'] = 'application/json'
          body = JSON.stringify(value)
        }

        const response = await fetch(url, {
          method,
          headers,
          body,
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

  function handleFileChange(file: File | null) {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }

    setFileError(null)

    if (!file) {
      setSelectedFile(null)
      setObjectUrl(null)
      if (mode === 'edit' && app?.logoPath && !logoCleared) {
        setLogoCleared(true)
      }
      return
    }

    setLogoCleared(false)

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setFileError('Only PNG, JPG, WebP, and SVG images are allowed')
      return
    }

    if (file.size > MAX_FILE_SIZE) {
      setFileError('File size must be under 500 KB')
      return
    }

    const url = URL.createObjectURL(file)
    objectUrlRef.current = url
    setSelectedFile(file)
    setObjectUrl(url)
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
                onChange={(e) => {
                  field.handleChange(e.target.value)
                  setCurrentName(e.target.value)
                }}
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

      <form.Field
        name="tags"
        children={(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
            <FieldLabel htmlFor={field.name}>Tags</FieldLabel>
            <FieldContent>
              <TagInput
                value={field.state.value}
                onChange={field.handleChange}
                suggestionsUrl="/api/apps/tags"
                placeholder="Type a tag and press Enter..."
              />
            </FieldContent>
            <FieldError errors={getFieldErrors(field.state.meta.errors)} />
          </Field>
        )}
      />

      <Field>
        <FieldLabel htmlFor="logo">Logo</FieldLabel>
        <FieldContent>
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 shrink-0 overflow-hidden border bg-card">
              <img src={previewSrc} alt="Logo preview" className="h-full w-full object-cover" />
            </div>
            <Input
              id="logo"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="flex-1"
              onChange={(e) => {
                handleFileChange(e.target.files?.[0] ?? null)
              }}
            />
          </div>
          {mode === 'edit' && (selectedFile || (app?.logoPath && !logoCleared)) ? (
            <button
              type="button"
              onClick={() => handleFileChange(null)}
              className="mt-1 text-xs text-muted-foreground underline hover:text-foreground"
            >
              Remove logo
            </button>
          ) : null}
          <FieldError errors={fileError ? [{ message: fileError }] : undefined} />
        </FieldContent>
      </Field>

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
