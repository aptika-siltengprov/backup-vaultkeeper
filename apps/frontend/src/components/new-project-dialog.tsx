import { EmojiPicker } from '@/components/shared/emoji-picker'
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
import { suggestProjectKey } from '@/lib/suggest-project-key'
import { createProject } from '@/services/create-project'
import { useForm } from '@tanstack/react-form'
import { useNavigate, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

const projectFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Project name is required')
    .max(100, 'Project name must not exceed 100 characters'),
  key: z
    .string()
    .regex(
      /^[A-Z][A-Z0-9]{1,5}$/,
      'Project key must be 2–6 uppercase alphanumeric characters starting with a letter',
    ),
  emoji: z.string().trim().min(1, 'Emoji is required').max(32),
})

interface NewProjectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: () => void
}

export function NewProjectDialog({ open, onOpenChange, onCreated }: NewProjectDialogProps) {
  const router = useRouter()
  const navigate = useNavigate()
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const keyManuallyEditedRef = React.useRef(false)
  const abortControllerRef = React.useRef<AbortController | null>(null)

  const form = useForm({
    defaultValues: {
      name: '',
      key: '',
      emoji: '📦',
    },
    validators: {
      onSubmit: projectFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})

      abortControllerRef.current?.abort()
      const controller = new AbortController()
      abortControllerRef.current = controller

      const result = await createProject(
        {
          name: value.name.trim(),
          key: value.key.trim().toUpperCase(),
          emoji: value.emoji.trim() || '📦',
        },
        controller.signal,
      )

      if (!result.success) {
        setServerError(result.error)
        if (result.fieldErrors) {
          setServerFieldErrors(result.fieldErrors)
        }
        return
      }

      toast.success(`Project "${result.data.name}" created`)
      onOpenChange(false)
      onCreated?.()
      await router.invalidate()
      await navigate({
        to: '/projects/$projectId',
        params: { projectId: String(result.data.id) },
      })
    },
  })
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      form.reset()
      keyManuallyEditedRef.current = false
      setServerError(null)
      setServerFieldErrors({})
    } else {
      abortControllerRef.current?.abort()
    }
    onOpenChange(nextOpen)
  }

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New project</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            void form.handleSubmit()
          }}
          className="space-y-4"
        >
          {serverError && !serverFieldErrors.key ? (
            <div
              role="alert"
              className="border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive"
            >
              {serverError}
            </div>
          ) : null}

          <div className="flex items-start gap-3">
            <form.Field name="emoji">
              {(field) => (
                <FieldWrapper
                  label="Icon"
                  errors={mergeErrors(field.state.meta.errors, serverFieldErrors.emoji)}
                >
                  <EmojiPicker
                    value={field.state.value}
                    onChange={(emoji) => field.handleChange(emoji)}
                    ariaLabel="Project emoji"
                  />
                </FieldWrapper>
              )}
            </form.Field>

            <div className="flex-1">
              <form.Field name="name">
                {(field) => (
                  <FieldWrapper
                    label="Project name"
                    htmlFor="new-project-name"
                    errors={mergeErrors(field.state.meta.errors, serverFieldErrors.name)}
                  >
                    <Input
                      id="new-project-name"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => {
                        const nextName = e.target.value
                        field.handleChange(nextName)
                        if (!keyManuallyEditedRef.current) {
                          form.setFieldValue('key', suggestProjectKey(nextName))
                        }
                      }}
                      placeholder="e.g. Task Manager"
                      autoFocus
                    />
                  </FieldWrapper>
                )}
              </form.Field>
            </div>
          </div>

          <form.Field name="key">
            {(field) => (
              <FieldWrapper
                label="Project key"
                htmlFor="new-project-key"
                errors={mergeErrors(field.state.meta.errors, serverFieldErrors.key)}
              >
                <Input
                  id="new-project-key"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    keyManuallyEditedRef.current = true
                    setServerFieldErrors((prev) => {
                      if (!prev.key) return prev
                      const next = { ...prev }
                      delete next.key
                      return next
                    })
                    field.handleChange(e.target.value.toUpperCase())
                  }}
                  placeholder="e.g. TM"
                  maxLength={6}
                  className="font-mono uppercase"
                />
                <p className="text-[11px] text-muted-foreground">
                  2–6 uppercase letters or digits starting with a letter. Cannot be changed later.
                </p>
              </FieldWrapper>
            )}
          </form.Field>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <form.Subscribe selector={(state) => [state.isSubmitting]}>
              {([isSubmitting]) => (
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Creating...' : 'Create project'}
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
