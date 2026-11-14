import * as React from 'react'
import { z } from 'zod'
import { useForm } from '@tanstack/react-form'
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
import { StatusBadge } from '@/components/shared/status-badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { getFieldErrors } from '@/components/shared/field-errors'
import { triggerBackup } from '@/services/trigger-backup'
import type { App, StorageTarget } from '@/types'

const triggerBackupFormSchema = z.object({
  storageTargetId: z
    .number()
    .int()
    .nullable()
    .refine((val) => val !== null, {
      message: 'Storage Target is required',
    }),
})

interface TriggerBackupDialogProps {
  app: App
  activeTargets: StorageTarget[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

export function TriggerBackupDialog({
  app,
  activeTargets,
  open,
  onOpenChange,
  onSuccess,
}: TriggerBackupDialogProps) {
  const [serverError, setServerError] = React.useState<string | null>(null)
  const abortControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  // Pre-selected default option logic, handles default target even if inactive
  const defaultOption = React.useMemo(() => {
    if (app.defaultStorageTargetId && app.defaultStorageTarget) {
      return {
        id: app.defaultStorageTargetId,
        name: app.defaultStorageTarget.name,
        status: app.defaultStorageTarget.status,
      }
    }
    return null
  }, [app.defaultStorageTargetId, app.defaultStorageTarget])

  const dropdownOptions = React.useMemo(() => {
    const list = [...activeTargets]
    if (defaultOption && !list.some((t) => t.id === defaultOption.id)) {
      list.unshift({
        id: defaultOption.id,
        name: defaultOption.name,
        status: defaultOption.status as 'active' | 'inactive',
        description: null,
        createdAt: '',
        updatedAt: '',
        deletedAt: null,
        type: 'local',
        localPath: '',
      } as StorageTarget)
    }
    return list
  }, [activeTargets, defaultOption])

  // Reset states when dialog opens/closes
  function handleOpenChange(newOpen: boolean) {
    if (!newOpen) {
      setServerError(null)
      abortControllerRef.current?.abort()
    }
    onOpenChange(newOpen)
  }

  const form = useForm({
    defaultValues: {
      storageTargetId: app.defaultStorageTargetId ?? null,
    },
    validators: {
      onChange: triggerBackupFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)

      if (value.storageTargetId === null) {
        return
      }

      abortControllerRef.current = new AbortController()
      const result = await triggerBackup(app.id, value.storageTargetId, {
        signal: abortControllerRef.current.signal,
      })
      abortControllerRef.current = null

      if (!result.success) {
        setServerError(result.error)
        toast.error(result.error || 'Failed to trigger backup')
        return
      }

      toast.success(`Backup triggered for ${app.name}`)
      onSuccess?.()
    },
  })

  // Watch for app.defaultStorageTargetId changes to update form default value
  React.useEffect(() => {
    if (open) {
      form.reset({
        storageTargetId: app.defaultStorageTargetId ?? null,
      })
    }
  }, [open, app.defaultStorageTargetId, form])

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Trigger Backup</DialogTitle>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            form.handleSubmit()
          }}
          className="space-y-4"
        >
          {/* App context display */}
          <div className="space-y-1.5 border p-3.5 bg-muted/30">
            <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              App
            </div>
            <div className="font-semibold text-sm">{app.name}</div>
            <a
              href={app.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-primary hover:underline font-mono truncate block"
            >
              {app.url}
            </a>
          </div>

          {serverError && (
            <div
              role="alert"
              className="text-xs font-normal text-destructive bg-destructive/10 p-2.5 border border-destructive/20"
            >
              {serverError}
            </div>
          )}

          <form.Field
            name="storageTargetId"
            children={(field) => (
              <FieldWrapper
                label="Storage Target"
                htmlFor={field.name}
                invalid={field.state.meta.errors.length > 0}
                errors={getFieldErrors(field.state.meta.errors)}
              >
                <Select
                  value={field.state.value ? String(field.state.value) : ''}
                  onValueChange={(val: string) => {
                    field.handleChange(val ? Number(val) : null)
                    setServerError(null)
                  }}
                >
                  <SelectTrigger className="w-full" aria-label="Storage Target">
                    <SelectValue placeholder="Select a Storage Target" />
                  </SelectTrigger>
                  <SelectContent>
                    {dropdownOptions.map((target) => (
                      <SelectItem key={target.id} value={String(target.id)}>
                        <span className="flex items-center gap-2">
                          <span>{target.name}</span>
                          <StatusBadge
                            status={target.status === 'active' ? 'success' : 'muted'}
                            size="sm"
                          >
                            {target.status === 'active' ? 'Active' : 'Inactive'}
                          </StatusBadge>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldWrapper>
            )}
          />

          <DialogFooter className="pt-2 gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={form.state.isSubmitting}>
              {form.state.isSubmitting ? 'Triggering...' : 'Trigger Backup'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
