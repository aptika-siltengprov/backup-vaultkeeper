// modular-architecture exception: Monitor configuration modal shell coordinating multiple probe types and form tabs.
import * as React from 'react'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { TagInput } from '@/components/shared/tag-input'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'
import { RiArrowDownSLine, RiArrowRightSLine, RiLoader2Line } from '@remixicon/react'

import { AssertionBuilder } from './assertion-builder.js'
import {
  type BuilderAssertion,
  monitorFormSchema,
  resolveInitialAuthType,
  toInitialMonitorState,
  toMonitorPayload,
} from '../../schemas/monitor-form-adapter.js'
import { createUptimeMonitor, updateUptimeMonitor } from '../../api/uptime-monitors-api.js'
import type { UptimeMonitor, UptimeProject, MonitorType } from '../../types/index.js'

import { HttpFields } from './http-fields.js'
import { TcpFields } from './tcp-fields.js'
import { DnsFields } from './dns-fields.js'
import { SslFields } from './ssl-fields.js'
import { MonitorAuthFields } from './monitor-auth-fields.js'
import { GeneralAdvancedFields } from './general-advanced-fields.js'

export interface MonitorModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: UptimeProject[]
  monitor?: UptimeMonitor | null
  defaultProjectId?: number
  defaultServiceId?: number
  onSuccess?: () => void
}

export function MonitorModal({
  open,
  onOpenChange,
  projects,
  monitor,
  defaultProjectId,
  defaultServiceId,
  onSuccess,
}: MonitorModalProps) {
  const router = useRouter()
  const isEditing = Boolean(monitor)
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [advancedOpen, setAdvancedOpen] = React.useState(false)

  const resolvedDefaultProjectId = monitor?.projectId ?? defaultProjectId ?? (projects[0]?.id || 1)
  const [selectedProjectId, setSelectedProjectId] = React.useState<number>(resolvedDefaultProjectId)
  const [selectedType, setSelectedType] = React.useState<MonitorType>(
    (monitor?.type ?? 'http') as MonitorType,
  )

  const selectedProjectObj = projects.find((p) => p.id === resolvedDefaultProjectId) || projects[0]
  const resolvedDefaultServiceId =
    monitor?.serviceId ?? defaultServiceId ?? (selectedProjectObj?.services?.[0]?.id || 1)
  const initialAuthType = resolveInitialAuthType(monitor)

  const initialState = React.useMemo(
    () =>
      toInitialMonitorState(monitor, {
        defaultProjectId: resolvedDefaultProjectId,
        defaultServiceId: resolvedDefaultServiceId,
      }),
    [monitor, resolvedDefaultProjectId, resolvedDefaultServiceId],
  )

  const [assertions, setAssertions] = React.useState<BuilderAssertion[]>(initialState.assertions)
  const [tags, setTags] = React.useState<string[]>(initialState.tags)

  const form = useForm({
    defaultValues: initialState.formValues,
    validators: {
      onChange: monitorFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})
      setIsSubmitting(true)

      try {
        const payloadResult = toMonitorPayload({
          values: value,
          selectedType,
          assertions,
          tags,
          isEditing,
          monitor,
        })

        if (!payloadResult.success) {
          setServerFieldErrors(payloadResult.fieldErrors)
          setIsSubmitting(false)
          return
        }

        const res =
          isEditing && monitor
            ? await updateUptimeMonitor(monitor.id, payloadResult.payload)
            : await createUptimeMonitor(payloadResult.payload)

        if (!res.success) {
          if (res.fieldErrors) {
            setServerFieldErrors(res.fieldErrors)
          }
          setServerError(res.error || 'Failed to save monitor')
          toast.error(res.error || 'Failed to save monitor')
          setIsSubmitting(false)
          return
        }

        toast.success(isEditing ? 'Monitor updated successfully' : 'Monitor created successfully')
        await router.invalidate()
        setIsSubmitting(false)
        onOpenChange(false)
        onSuccess?.()
      } catch (err: unknown) {
        const errorMsg =
          err instanceof Error
            ? err.message
            : isEditing
              ? 'Failed to update monitor'
              : 'Failed to create monitor'
        setServerError(errorMsg)
        setIsSubmitting(false)
      }
    },
  })

  const prevOpenRef = React.useRef(open)
  React.useEffect(() => {
    if (!prevOpenRef.current && open) {
      setServerError(null)
      setServerFieldErrors({})
      setIsSubmitting(false)
      setAdvancedOpen(false)
      setSelectedProjectId(resolvedDefaultProjectId)
      setSelectedType((monitor?.type ?? 'http') as MonitorType)
      setAssertions(initialState.assertions)
      setTags(initialState.tags)
      form.reset(initialState.formValues)
    }
    prevOpenRef.current = open
  }, [open, monitor, resolvedDefaultProjectId, initialState, form])

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0]
  const projectServices = activeProject?.services || []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Monitor' : 'Create Monitor'}</DialogTitle>
        </DialogHeader>

        {serverError && (
          <div className="rounded-md bg-destructive/15 p-3 text-xs text-destructive">
            {serverError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            form.handleSubmit()
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <form.Field name="projectId">
              {(field) => (
                <FieldWrapper
                  label="Project"
                  htmlFor={field.name}
                  invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
                  errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                >
                  <select
                    id={field.name}
                    disabled={isEditing}
                    value={String(field.state.value)}
                    onChange={(e) => {
                      const nextProjId = Number(e.target.value)
                      field.handleChange(nextProjId)
                      setSelectedProjectId(nextProjId)
                      const nextProj = projects.find((p) => p.id === nextProjId)
                      if (nextProj?.services?.[0]) {
                        form.setFieldValue('serviceId', nextProj.services[0].id)
                      }
                    }}
                    className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs disabled:opacity-50"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </FieldWrapper>
              )}
            </form.Field>

            <form.Field name="serviceId">
              {(field) => (
                <FieldWrapper
                  label="Service"
                  htmlFor={field.name}
                  invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
                  errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                >
                  <select
                    id={field.name}
                    value={String(field.state.value)}
                    onChange={(e) => field.handleChange(Number(e.target.value))}
                    className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                  >
                    {projectServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </FieldWrapper>
              )}
            </form.Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <form.Field name="type">
              {(field) => (
                <FieldWrapper
                  label="Type"
                  htmlFor={field.name}
                  invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
                  errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                >
                  <select
                    id={field.name}
                    disabled={isEditing}
                    value={selectedType}
                    onChange={(e) => {
                      const nextType = e.target.value as MonitorType
                      field.handleChange(nextType)
                      setSelectedType(nextType)
                    }}
                    className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs disabled:opacity-50"
                  >
                    <option value="http">HTTP / API</option>
                    <option value="tcp">TCP Reachability</option>
                    <option value="dns">DNS Resolution</option>
                    <option value="ssl">SSL / TLS Certificate</option>
                  </select>
                </FieldWrapper>
              )}
            </form.Field>

            <form.Field name="name">
              {(field) => (
                <FieldWrapper
                  label="Name"
                  htmlFor={field.name}
                  invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
                  errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                >
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder="Auth Health Endpoint"
                    className="h-8 text-xs"
                  />
                </FieldWrapper>
              )}
            </form.Field>
          </div>

          {selectedType === 'http' && (
            <form.Field name="target_url">
              {(field) => (
                <FieldWrapper
                  label="Target URL"
                  htmlFor={field.name}
                  invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
                  errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                >
                  <Input
                    id={field.name}
                    value={field.state.value ?? ''}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder="https://example.com/api/health"
                    className="h-8 text-xs font-mono"
                  />
                </FieldWrapper>
              )}
            </form.Field>
          )}

          {selectedType === 'tcp' && (
            <TcpFields form={form} serverFieldErrors={serverFieldErrors} />
          )}
          {selectedType === 'dns' && (
            <DnsFields form={form} serverFieldErrors={serverFieldErrors} />
          )}
          {selectedType === 'ssl' && (
            <SslFields form={form} serverFieldErrors={serverFieldErrors} />
          )}

          <div className="grid grid-cols-2 gap-3">
            <form.Field name="interval_seconds">
              {(field) => (
                <FieldWrapper
                  label="Interval"
                  htmlFor={field.name}
                  invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
                  errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                >
                  <select
                    id={field.name}
                    value={
                      [30, 60, 300, 600].includes(field.state.value) ? field.state.value : 'custom'
                    }
                    onChange={(e) => {
                      const val = e.target.value
                      if (val === 'custom') {
                        if ([30, 60, 300, 600].includes(field.state.value)) {
                          field.handleChange(120)
                        }
                      } else {
                        field.handleChange(Number(val))
                      }
                    }}
                    className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                  >
                    <option value={30}>30s (Frequent)</option>
                    <option value={60}>60s / 1m (Default)</option>
                    <option value={300}>300s / 5m</option>
                    <option value={600}>600s / 10m</option>
                    <option value="custom">Custom interval...</option>
                  </select>
                  {![30, 60, 300, 600].includes(field.state.value) && (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <Input
                        type="number"
                        min={30}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(Number(e.target.value))}
                        className="h-7 text-xs"
                        placeholder="Seconds (min 30)"
                      />
                      <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                        seconds
                      </span>
                    </div>
                  )}
                </FieldWrapper>
              )}
            </form.Field>

            <form.Field name="environment">
              {(field) => (
                <FieldWrapper
                  label="Environment"
                  htmlFor={field.name}
                  invalid={field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]}
                  errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                >
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder="production, staging, dev"
                    className="h-8 text-xs"
                  />
                </FieldWrapper>
              )}
            </form.Field>
          </div>

          <div>
            <Label className="text-xs mb-1 block">Tags</Label>
            <TagInput
              value={tags}
              onChange={setTags}
              placeholder="Add tag (e.g. customer-facing) and press Enter..."
              suggestionsUrl="/api/uptime/tags"
            />
          </div>

          <form.Field name="critical">
            {(field) => (
              <div className="flex items-center space-x-2 pt-1">
                <Checkbox
                  id={field.name}
                  checked={field.state.value}
                  onCheckedChange={(val) => field.handleChange(Boolean(val))}
                />
                <Label htmlFor={field.name} className="cursor-pointer font-normal text-xs">
                  Critical Monitor (affects parent Service and Project health)
                </Label>
              </div>
            )}
          </form.Field>

          {/* Collapsible Advanced Settings */}
          <div className="pt-2 border-t">
            <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full flex items-center justify-between p-2 h-8 text-xs font-medium"
                >
                  <span>Advanced Settings</span>
                  {advancedOpen ? (
                    <RiArrowDownSLine className="size-4" />
                  ) : (
                    <RiArrowRightSLine className="size-4" />
                  )}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-3 space-y-3.5 border-t mt-1">
                <GeneralAdvancedFields form={form} serverFieldErrors={serverFieldErrors} />

                {selectedType === 'http' && (
                  <>
                    <HttpFields form={form} serverFieldErrors={serverFieldErrors} />
                    <MonitorAuthFields
                      form={form}
                      serverFieldErrors={serverFieldErrors}
                      isEditing={isEditing}
                      monitor={monitor}
                      initialAuthType={initialAuthType}
                    />
                    <div className="pt-2 border-t">
                      <AssertionBuilder assertions={assertions} onChange={setAssertions} />
                    </div>
                  </>
                )}
              </CollapsibleContent>
            </Collapsible>
          </div>

          <DialogFooter className="pt-3">
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting && <RiLoader2Line className="animate-spin size-3.5 mr-1 inline" />}
              {isEditing ? 'Save Changes' : 'Create Monitor'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
