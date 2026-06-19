import * as React from 'react'
import { z } from 'zod'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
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
import { Field, FieldLabel, FieldError, FieldContent } from '@/components/ui/field'
import { createAppKey } from '@/services/create-app-key'

const labelSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Label is required')
    .max(50, 'Label must not exceed 50 characters'),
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

function clearServerError(
  fieldName: string,
  serverFieldErrors: Record<string, string[]>,
  setServerFieldErrors: React.Dispatch<React.SetStateAction<Record<string, string[]>>>,
) {
  if (serverFieldErrors[fieldName]) {
    setServerFieldErrors((prev) => {
      const copy = { ...prev }
      delete copy[fieldName]
      return copy
    })
  }
}

interface InputFormBodyProps {
  appId: number
  onSuccess: (rawKey: string) => void
}

function InputFormBody({ appId, onSuccess }: InputFormBodyProps) {
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const abortControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  const form = useForm({
    defaultValues: {
      label: '',
    },
    validators: {
      onChange: labelSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})

      abortControllerRef.current = new AbortController()
      const result = await createAppKey(appId, {
        values: value,
        signal: abortControllerRef.current.signal,
      })
      abortControllerRef.current = null

      if (!result.success) {
        setServerError(result.error)
        if (result.fieldErrors) {
          setServerFieldErrors(result.fieldErrors)
        }
        toast.error(result.error || 'Failed to create app key')
        return
      }

      toast.success('App key created successfully')
      onSuccess(result.data.key)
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
        name="label"
        children={(field) => (
          <Field
            data-invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
          >
            <FieldLabel htmlFor={field.name}>Label</FieldLabel>
            <FieldContent>
              <Input
                id={field.name}
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                  clearServerError(field.name, serverFieldErrors, setServerFieldErrors)
                }}
                placeholder="Production Key"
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

      <DialogFooter className="gap-2 sm:gap-0">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={form.state.isSubmitting}>
          {form.state.isSubmitting ? 'Creating...' : 'Create Key'}
        </Button>
      </DialogFooter>
    </form>
  )
}

interface RevealBodyProps {
  rawKey: string
}

function RevealBody({ rawKey }: RevealBodyProps) {
  const [copiedStatus, setCopiedStatus] = React.useState<'idle' | 'success' | 'fallback'>('idle')
  const inputRef = React.useRef<HTMLInputElement>(null)

  async function handleCopy() {
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        throw new Error('Clipboard API not supported')
      }
      await navigator.clipboard.writeText(rawKey)
      setCopiedStatus('success')
      toast.success('Key copied to clipboard')
      setTimeout(() => setCopiedStatus('idle'), 2000)
    } catch {
      inputRef.current?.select()
      setCopiedStatus('fallback')
      toast.error('Failed to copy automatically')
      setTimeout(() => setCopiedStatus('idle'), 4000)
    }
  }

  return (
    <div className="space-y-4">
      <div
        role="alert"
        className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-900 p-2.5"
      >
        Copy this key now. You won't be able to see it again.
      </div>
      <div className="space-y-1">
        <Input
          ref={inputRef}
          value={rawKey}
          readOnly
          onFocus={(e) => e.target.select()}
          className="font-mono text-xs"
        />
        {copiedStatus === 'fallback' && (
          <p className="text-[10px] text-destructive font-medium">
            Failed to copy automatically. Please copy the selected text manually (Ctrl+C / Cmd+C).
          </p>
        )}
      </div>
      <DialogFooter className="gap-2 sm:gap-0">
        <Button onClick={handleCopy} variant="outline">
          {copiedStatus === 'success'
            ? 'Copied!'
            : copiedStatus === 'fallback'
              ? 'Copy manually'
              : 'Copy to clipboard'}
        </Button>
        <DialogClose asChild>
          <Button type="button">Done</Button>
        </DialogClose>
      </DialogFooter>
    </div>
  )
}

interface CreateKeyDialogProps {
  appId: number
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CreateKeyDialog({ appId, open, onOpenChange }: CreateKeyDialogProps) {
  const router = useRouter()
  const [mode, setMode] = React.useState<'input' | 'reveal'>('input')
  const [rawKey, setRawKey] = React.useState<string | null>(null)
  const keyCreatedRef = React.useRef(false)

  function handleOpenChange(newOpen: boolean) {
    if (!newOpen) {
      if (keyCreatedRef.current) {
        router.invalidate()
        keyCreatedRef.current = false
      }
      setRawKey(null)
      setMode('input')
    } else {
      keyCreatedRef.current = false
    }
    onOpenChange(newOpen)
  }

  function handleKeyCreated(key: string) {
    setRawKey(key)
    setMode('reveal')
    keyCreatedRef.current = true
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Create Key</DialogTitle>
        </DialogHeader>
        {mode === 'input' ? (
          <InputFormBody appId={appId} onSuccess={handleKeyCreated} />
        ) : rawKey ? (
          <RevealBody rawKey={rawKey} />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
