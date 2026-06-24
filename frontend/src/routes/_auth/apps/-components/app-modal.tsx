import { getFieldErrors } from '@/components/shared/field-errors'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { TagInput } from '@/components/shared/tag-input'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { createApp } from '@/services/create-app'
import { updateApp } from '@/services/update-app'
import { list as listStorageTargets } from '@/services/storage-targets-api'
import type { App, StorageTarget } from '@/types'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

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
  defaultStorageTargetId: z.number().int().nullable(),
  backupSchedule: z.string().nullable(),
  verificationSchedule: z.string().nullable(),
})

interface AppFormProps {
  mode: 'create' | 'edit'
  app?: App
  onSuccess: () => void
}

function AppForm({ mode, app, onSuccess }: AppFormProps) {
  const router = useRouter()
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [fileError, setFileError] = React.useState<string | null>(null)
  const [currentName, setCurrentName] = React.useState(app?.name ?? '')
  const [objectUrl, setObjectUrl] = React.useState<string | null>(null)
  const [logoCleared, setLogoCleared] = React.useState(false)
  const [storageTargets, setStorageTargets] = React.useState<StorageTarget[]>([])
  const objectUrlRef = React.useRef<string | null>(null)
  const abortControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    let active = true
    listStorageTargets()
      .then((targets) => {
        if (active) {
          setStorageTargets(targets)
        }
      })
      .catch((err) => {
        console.error('Failed to load storage targets:', err)
      })
    return () => {
      active = false
    }
  }, [])

  React.useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
      }
      abortControllerRef.current?.abort()
    }
  }, [])

  const activeTargets = React.useMemo(() => {
    return storageTargets.filter((t) => t.status === 'active')
  }, [storageTargets])

  const identiconUrl = `https://api.dicebear.com/10.x/identicon/svg?backgroundColor=ffffff&seed=${encodeURIComponent(currentName || '')}`
  const previewSrc =
    objectUrl ??
    (mode === 'edit' && app?.logoPath && !logoCleared ? `/${app.logoPath}` : identiconUrl)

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
      name: app?.name ?? '',
      url: app?.url ?? '',
      description: app?.description ?? '',
      status: app?.status ?? 'active',
      tags: app?.tags ?? [],
      defaultStorageTargetId: app?.defaultStorageTargetId ?? null,
      backupSchedule: app?.backupSchedule ?? null,
      verificationSchedule: app?.verificationSchedule ?? null,
    },
    validators: {
      onChange: appFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})

      abortControllerRef.current = new AbortController()
      const result =
        mode === 'create'
          ? await createApp({
              values: value,
              file: selectedFile,
              signal: abortControllerRef.current.signal,
            })
          : await updateApp({
              appId: app!.id,
              values: value,
              file: selectedFile,
              clearLogo: logoCleared,
              signal: abortControllerRef.current.signal,
            })
      abortControllerRef.current = null

      if (!result.success) {
        setServerError(result.error)
        if (result.fieldErrors) {
          setServerFieldErrors(result.fieldErrors)
        }
        toast.error(
          result.error || (mode === 'create' ? 'Failed to create app' : 'Failed to update app'),
        )
        return
      }

      toast.success(mode === 'create' ? 'App created successfully' : 'App updated successfully')
      await router.invalidate()
      onSuccess()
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
      {serverError && Object.keys(serverFieldErrors).length === 0 ? (
        <div role="alert" className="text-xs font-normal text-destructive bg-destructive/10 p-2.5">
          {serverError}
        </div>
      ) : null}

      <form.Field
        name="name"
        children={(field) => (
          <FieldWrapper
            label="Name"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
            errors={[
              ...getFieldErrors(field.state.meta.errors),
              ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
            ]}
          >
            <Input
              id={field.name}
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => {
                field.handleChange(e.target.value)
                setCurrentName(e.target.value)
                clearServerError(field.name)
              }}
              placeholder="My Awesome App"
            />
          </FieldWrapper>
        )}
      />

      <form.Field
        name="url"
        children={(field) => (
          <FieldWrapper
            label="URL"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
            errors={[
              ...getFieldErrors(field.state.meta.errors),
              ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
            ]}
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
              placeholder="https://example.com"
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
            invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
            errors={[
              ...getFieldErrors(field.state.meta.errors),
              ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
            ]}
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
              placeholder="App description..."
            />
          </FieldWrapper>
        )}
      />

      <form.Field
        name="status"
        children={(field) => (
          <FieldWrapper
            label="Status"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
            errors={[
              ...getFieldErrors(field.state.meta.errors),
              ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
            ]}
          >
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
          </FieldWrapper>
        )}
      />

      <form.Field
        name="defaultStorageTargetId"
        children={(field) => (
          <FieldWrapper
            label="Default Storage Target"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
            errors={[
              ...getFieldErrors(field.state.meta.errors),
              ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
            ]}
          >
            <Select
              value={field.state.value ? String(field.state.value) : 'none'}
              onValueChange={(val: string) => {
                field.handleChange(val === 'none' ? null : Number(val))
                clearServerError(field.name)
              }}
            >
              <SelectTrigger className="w-full" aria-label="Default Storage Target">
                <SelectValue placeholder="Select a default target" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {activeTargets.map((target) => (
                  <SelectItem key={target.id} value={String(target.id)}>
                    {target.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldWrapper>
        )}
      />

      <form.Field
        name="backupSchedule"
        children={(field) => (
          <FieldWrapper
            label="Backup Schedule (Cron)"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
            errors={[
              ...getFieldErrors(field.state.meta.errors),
              ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
            ]}
          >
            <Input
              id={field.name}
              name={field.name}
              value={field.state.value ?? ''}
              onBlur={field.handleBlur}
              onChange={(e) => {
                field.handleChange(e.target.value || null)
                clearServerError(field.name)
              }}
              placeholder="0 2 * * *"
            />
            <div className="flex gap-2 mt-2">
              <button
                type="button"
                onClick={() => field.handleChange('0 * * * *')}
                className="text-xs text-muted-foreground underline hover:text-foreground"
              >
                Hourly
              </button>
              <button
                type="button"
                onClick={() => field.handleChange('0 2 * * *')}
                className="text-xs text-muted-foreground underline hover:text-foreground"
              >
                Daily at 2 AM
              </button>
              <button
                type="button"
                onClick={() => field.handleChange('0 2 * * 0')}
                className="text-xs text-muted-foreground underline hover:text-foreground"
              >
                Weekly on Sunday
              </button>
            </div>
          </FieldWrapper>
        )}
      />

      <form.Field
        name="verificationSchedule"
        children={(field) => (
          <FieldWrapper
            label="Verification Schedule (Cron)"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
            errors={[
              ...getFieldErrors(field.state.meta.errors),
              ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
            ]}
          >
            <Input
              id={field.name}
              name={field.name}
              value={field.state.value ?? ''}
              onBlur={field.handleBlur}
              onChange={(e) => {
                field.handleChange(e.target.value || null)
                clearServerError(field.name)
              }}
              placeholder="0 2 * * *"
            />
            <div className="flex gap-2 mt-2">
              <button
                type="button"
                onClick={() => field.handleChange('0 * * * *')}
                className="text-xs text-muted-foreground underline hover:text-foreground"
              >
                Hourly
              </button>
              <button
                type="button"
                onClick={() => field.handleChange('0 2 * * *')}
                className="text-xs text-muted-foreground underline hover:text-foreground"
              >
                Daily at 2 AM
              </button>
              <button
                type="button"
                onClick={() => field.handleChange('0 2 * * 0')}
                className="text-xs text-muted-foreground underline hover:text-foreground"
              >
                Weekly on Sunday
              </button>
            </div>
          </FieldWrapper>
        )}
      />

      <form.Field
        name="tags"
        children={(field) => (
          <FieldWrapper
            label="Tags"
            htmlFor={field.name}
            invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
            errors={[
              ...getFieldErrors(field.state.meta.errors),
              ...(serverFieldErrors[field.name]?.map((msg) => ({ message: msg })) || []),
            ]}
          >
            <TagInput
              value={field.state.value}
              onChange={(tags) => {
                field.handleChange(tags)
                clearServerError(field.name)
              }}
              suggestionsUrl="/api/apps/tags"
              placeholder="Type a tag and press Enter..."
            />
          </FieldWrapper>
        )}
      />

      <FieldWrapper
        label="Logo"
        htmlFor="logo"
        errors={fileError ? [{ message: fileError }] : undefined}
        invalid={!!fileError}
      >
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
      </FieldWrapper>

      <DialogFooter className="pt-2 gap-2">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={form.state.isSubmitting}>
          {form.state.isSubmitting ? 'Saving...' : 'Save App'}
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
      <DialogContent aria-describedby={undefined} className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Add App' : 'Edit App'}</DialogTitle>
        </DialogHeader>
        <div className="max-h-[75vh] overflow-y-auto no-scrollbar">
          <AppForm
            key={`${mode}-${app?.id ?? 'new'}`}
            mode={mode}
            app={app}
            onSuccess={() => onOpenChange(false)}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
