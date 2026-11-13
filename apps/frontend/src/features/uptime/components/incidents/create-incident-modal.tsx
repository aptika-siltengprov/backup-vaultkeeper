// modular-architecture exception: Cohesive manual incident creation modal and form validation.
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
import { createUptimeIncident } from '../../api/uptime-incidents-api.js'
import type { UptimeMonitor } from '../../types/index.js'
import { RiLoader2Line } from '@remixicon/react'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

export const createIncidentFormSchema = z.object({
  monitorId: z.number().int().positive('Monitor selection is required'),
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  severity: z.enum(['down', 'degraded']),
  message: z.string().max(2000, 'Message must be at most 2000 characters').optional(),
})

export interface CreateIncidentModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  monitors: UptimeMonitor[]
  onSuccess?: () => void
}

export function CreateIncidentModal({
  open,
  onOpenChange,
  monitors,
  onSuccess,
}: CreateIncidentModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Open Manual Incident</DialogTitle>
        </DialogHeader>
        {open && (
          <CreateIncidentForm
            monitors={monitors}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function CreateIncidentForm({
  monitors,
  onOpenChange,
  onSuccess,
}: {
  monitors: UptimeMonitor[]
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}) {
  const router = useRouter()
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const defaultMonitorId = monitors[0]?.id ?? 0

  const form = useForm({
    defaultValues: {
      monitorId: defaultMonitorId,
      title: '',
      severity: 'down' as 'down' | 'degraded',
      message: '',
    },
    validators: {
      onChange: ({ value }) => {
        const result = createIncidentFormSchema.safeParse(value)
        if (!result.success) {
          const formatted = result.error.format()
          return {
            monitorId: formatted.monitorId?._errors[0],
            title: formatted.title?._errors[0],
            severity: formatted.severity?._errors[0],
            message: formatted.message?._errors[0],
          }
        }
        return undefined
      },
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})
      setIsSubmitting(true)

      try {
        const res = await createUptimeIncident({
          monitorId: Number(value.monitorId),
          title: value.title,
          cause: value.title,
          severity: value.severity,
          message: value.message || undefined,
        })

        if (!res.success) {
          if (res.fieldErrors) {
            setServerFieldErrors(res.fieldErrors)
          }
          setServerError(res.error || 'Failed to open incident')
          toast.error(res.error || 'Failed to open incident')
          setIsSubmitting(false)
          return
        }

        toast.success('Incident opened successfully')
        await router.invalidate()
        setIsSubmitting(false)
        onOpenChange(false)
        onSuccess?.()
      } catch (err) {
        setServerError((err as Error).message)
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
      {serverError && (
        <div className="rounded-md bg-destructive/15 p-3 text-xs text-destructive">
          {serverError}
        </div>
      )}

      {/* Monitor selection */}
      <form.Field name="monitorId">
        {(field) => {
          const errors = mergeErrors(
            field.state.meta.errors,
            serverFieldErrors.monitorId ?? serverFieldErrors.monitor_id,
          )
          return (
            <FieldWrapper label="Monitor" errors={errors} htmlFor="incident-monitor">
              <select
                id="incident-monitor"
                value={field.state.value}
                onChange={(e) => field.handleChange(Number(e.target.value))}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
              >
                {monitors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.type.toUpperCase()})
                  </option>
                ))}
              </select>
            </FieldWrapper>
          )
        }}
      </form.Field>

      {/* Incident Title */}
      <form.Field name="title">
        {(field) => {
          const errors = mergeErrors(field.state.meta.errors, serverFieldErrors.title)
          return (
            <FieldWrapper label="Title" errors={errors} htmlFor="incident-title">
              <Input
                id="incident-title"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="e.g. Major Gateway Incident"
              />
            </FieldWrapper>
          )
        }}
      </form.Field>

      {/* Severity selection */}
      <form.Field name="severity">
        {(field) => {
          const errors = mergeErrors(field.state.meta.errors, serverFieldErrors.severity)
          return (
            <FieldWrapper label="Severity" errors={errors} htmlFor="incident-severity">
              <select
                id="incident-severity"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value as 'down' | 'degraded')}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
              >
                <option value="down">Down (Critical Incident)</option>
                <option value="degraded">Degraded (Performance Slowdown)</option>
              </select>
            </FieldWrapper>
          )
        }}
      </form.Field>

      {/* Initial Note / Message */}
      <form.Field name="message">
        {(field) => {
          const errors = mergeErrors(field.state.meta.errors, serverFieldErrors.message)
          return (
            <FieldWrapper
              label="Initial Note (Optional)"
              errors={errors}
              htmlFor="incident-message"
            >
              <Textarea
                id="incident-message"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="Describe observations, root cause or preliminary triage..."
                rows={3}
              />
            </FieldWrapper>
          )
        }}
      </form.Field>

      <DialogFooter className="pt-2">
        <DialogClose asChild>
          <Button type="button" variant="outline" size="sm">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" size="sm" disabled={isSubmitting}>
          {isSubmitting && <RiLoader2Line className="animate-spin size-3.5 mr-1" />}
          Open Incident
        </Button>
      </DialogFooter>
    </form>
  )
}
