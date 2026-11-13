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
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { TagInput } from '@/components/shared/tag-input'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { mergeErrors } from '@/components/shared/field-errors'
import { AssertionBuilder, type BuilderAssertion } from './assertion-builder'
import {
  SECRET_MASK,
  monitorFormSchema,
  resolveInitialAuthType,
  toInitialMonitorState,
  toMonitorPayload,
  type DnsRecordType,
} from './monitor-form-adapter'
import { createUptimeMonitor } from '@/services/create-uptime-monitor'
import { updateUptimeMonitor } from '@/services/update-uptime-monitor'
import type { UptimeMonitor, UptimeProject, MonitorType } from '@/types/uptime'
import { RiArrowDownSLine, RiArrowRightSLine, RiLoader2Line } from '@remixicon/react'

export interface MonitorModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: UptimeProject[]
  monitor?: UptimeMonitor | null
  onSuccess?: () => void
}

export function MonitorModal({
  open,
  onOpenChange,
  projects,
  monitor,
  onSuccess,
}: MonitorModalProps) {
  const router = useRouter()
  const isEditing = Boolean(monitor)
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [advancedOpen, setAdvancedOpen] = React.useState(false)

  const defaultProjectId = monitor?.projectId ?? (projects[0]?.id || 1)
  const [selectedProjectId, setSelectedProjectId] = React.useState<number>(defaultProjectId)
  const [selectedType, setSelectedType] = React.useState<MonitorType>(
    (monitor?.type ?? 'http') as MonitorType,
  )

  const selectedProjectObj = projects.find((p) => p.id === defaultProjectId) || projects[0]
  const defaultServiceId = monitor?.serviceId ?? (selectedProjectObj?.services?.[0]?.id || 1)

  const initialAuthType = resolveInitialAuthType(monitor)

  const initialState = React.useMemo(
    () => toInitialMonitorState(monitor, { defaultProjectId, defaultServiceId }),
    [monitor, defaultProjectId, defaultServiceId],
  )

  // Assertions
  const [assertions, setAssertions] = React.useState<BuilderAssertion[]>(initialState.assertions)

  // Tags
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
      } catch (err) {
        setServerError((err as Error).message)
        setIsSubmitting(false)
      }
    },
  })

  const activeProject = projects.find((p) => p.id === Number(selectedProjectId))
  const projectServices = activeProject?.services || []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Monitor' : 'Create Monitor'}</DialogTitle>
        </DialogHeader>

        {serverError && (
          <div role="alert" className="text-xs text-destructive bg-destructive/10 p-2.5 rounded">
            {serverError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            form.handleSubmit()
          }}
          className="space-y-4 pt-2 text-xs"
        >
          {/* Upfront Basic Settings */}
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
                    value={field.state.value}
                    onChange={(e) => {
                      const nextPid = Number(e.target.value)
                      field.handleChange(nextPid)
                      setSelectedProjectId(nextPid)
                      const nextProj = projects.find((p) => p.id === nextPid)
                      if (nextProj?.services?.[0]) {
                        form.setFieldValue('serviceId', nextProj.services[0].id)
                      }
                    }}
                    className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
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
                    value={field.state.value}
                    onChange={(e) => field.handleChange(Number(e.target.value))}
                    className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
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
                    className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs disabled:opacity-50"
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

          {/* Type-specific target fields */}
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
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <form.Field name="target_host">
                  {(field) => (
                    <FieldWrapper
                      label="Target Host"
                      htmlFor={field.name}
                      invalid={
                        field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                      }
                      errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                    >
                      <Input
                        id={field.name}
                        value={field.state.value ?? ''}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="db.example.com or 198.51.100.5"
                        className="h-8 text-xs font-mono"
                      />
                    </FieldWrapper>
                  )}
                </form.Field>
              </div>
              <div>
                <form.Field name="target_port">
                  {(field) => (
                    <FieldWrapper
                      label="Port"
                      htmlFor={field.name}
                      invalid={
                        field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                      }
                      errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                    >
                      <Input
                        id={field.name}
                        value={field.state.value ?? ''}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="5432"
                        className="h-8 text-xs font-mono"
                      />
                    </FieldWrapper>
                  )}
                </form.Field>
              </div>
            </div>
          )}

          {selectedType === 'dns' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <form.Field name="target_host">
                    {(field) => (
                      <FieldWrapper
                        label="Target Host"
                        htmlFor={field.name}
                        invalid={
                          field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                        }
                        errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                      >
                        <Input
                          id={field.name}
                          value={field.state.value ?? ''}
                          onChange={(e) => field.handleChange(e.target.value)}
                          placeholder="api.example.com"
                          className="h-8 text-xs font-mono"
                        />
                      </FieldWrapper>
                    )}
                  </form.Field>
                </div>
                <div>
                  <form.Field name="dns_record_type">
                    {(field) => (
                      <FieldWrapper label="Record Type" htmlFor={field.name}>
                        <select
                          id={field.name}
                          value={field.state.value}
                          onChange={(e) => field.handleChange(e.target.value as DnsRecordType)}
                          className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                        >
                          <option value="A">A</option>
                          <option value="AAAA">AAAA</option>
                          <option value="CNAME">CNAME</option>
                          <option value="MX">MX</option>
                          <option value="TXT">TXT</option>
                          <option value="NS">NS</option>
                        </select>
                      </FieldWrapper>
                    )}
                  </form.Field>
                </div>
              </div>
              <div>
                <form.Field name="dns_expected_value">
                  {(field) => (
                    <FieldWrapper
                      label="Expected Value"
                      htmlFor={field.name}
                      invalid={
                        field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                      }
                      errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                    >
                      <Input
                        id={field.name}
                        value={field.state.value ?? ''}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="Expected IP, CNAME, or TXT record content"
                        className="h-8 text-xs font-mono"
                      />
                    </FieldWrapper>
                  )}
                </form.Field>
              </div>
            </div>
          )}

          {selectedType === 'ssl' && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <form.Field name="target_host">
                  {(field) => (
                    <FieldWrapper
                      label="Target Host"
                      htmlFor={field.name}
                      invalid={
                        field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                      }
                      errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                    >
                      <Input
                        id={field.name}
                        value={field.state.value ?? ''}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="example.com"
                        className="h-8 text-xs font-mono"
                      />
                    </FieldWrapper>
                  )}
                </form.Field>
              </div>
              <div>
                <form.Field name="target_port">
                  {(field) => (
                    <FieldWrapper label="Port" htmlFor={field.name}>
                      <Input
                        id={field.name}
                        value={field.state.value ?? '443'}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="443"
                        className="h-8 text-xs font-mono"
                      />
                    </FieldWrapper>
                  )}
                </form.Field>
              </div>
              <div>
                <form.Field name="ssl_warn_days">
                  {(field) => (
                    <FieldWrapper
                      label="Warn Days Before Expiry"
                      htmlFor={field.name}
                      invalid={
                        field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                      }
                      errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                    >
                      <Input
                        id={field.name}
                        type="number"
                        min={1}
                        max={365}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(Number(e.target.value))}
                        className="h-8 text-xs font-mono"
                      />
                    </FieldWrapper>
                  )}
                </form.Field>
              </div>
            </div>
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
                    className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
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
                <div className="grid grid-cols-4 gap-2.5">
                  <form.Field name="timeout_ms">
                    {(field) => (
                      <FieldWrapper
                        label="Timeout (ms)"
                        htmlFor={field.name}
                        invalid={
                          field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                        }
                        errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                      >
                        <Input
                          id={field.name}
                          type="number"
                          value={field.state.value}
                          onChange={(e) => field.handleChange(Number(e.target.value))}
                          className="h-8 text-xs font-mono"
                        />
                      </FieldWrapper>
                    )}
                  </form.Field>
                  <form.Field name="retry_attempts">
                    {(field) => (
                      <FieldWrapper
                        label="Retry Attempts"
                        htmlFor={field.name}
                        invalid={
                          field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                        }
                        errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                      >
                        <Input
                          id={field.name}
                          type="number"
                          value={field.state.value}
                          onChange={(e) => field.handleChange(Number(e.target.value))}
                          className="h-8 text-xs font-mono"
                        />
                      </FieldWrapper>
                    )}
                  </form.Field>
                  <form.Field name="retry_interval_ms">
                    {(field) => (
                      <FieldWrapper
                        label="Retry Gap (ms)"
                        htmlFor={field.name}
                        invalid={
                          field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                        }
                        errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                      >
                        <Input
                          id={field.name}
                          type="number"
                          value={field.state.value}
                          onChange={(e) => field.handleChange(Number(e.target.value))}
                          className="h-8 text-xs font-mono"
                        />
                      </FieldWrapper>
                    )}
                  </form.Field>
                  <form.Field name="failure_threshold">
                    {(field) => (
                      <FieldWrapper
                        label="Fail Threshold"
                        htmlFor={field.name}
                        invalid={
                          field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                        }
                        errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                      >
                        <Input
                          id={field.name}
                          type="number"
                          value={field.state.value}
                          onChange={(e) => field.handleChange(Number(e.target.value))}
                          className="h-8 text-xs font-mono"
                        />
                      </FieldWrapper>
                    )}
                  </form.Field>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <form.Field name="degraded_threshold_ms">
                    {(field) => (
                      <FieldWrapper
                        label="Degraded Latency Threshold (ms)"
                        htmlFor={field.name}
                        invalid={
                          field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                        }
                        errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
                      >
                        <Input
                          id={field.name}
                          value={field.state.value}
                          placeholder="e.g. 1500"
                          onChange={(e) => field.handleChange(e.target.value)}
                          className="h-8 text-xs font-mono"
                        />
                      </FieldWrapper>
                    )}
                  </form.Field>
                  <form.Field name="incident_on_degraded">
                    {(field) => (
                      <div className="flex items-center space-x-2 pt-5">
                        <Checkbox
                          id={field.name}
                          checked={field.state.value}
                          onCheckedChange={(val) => field.handleChange(Boolean(val))}
                        />
                        <Label htmlFor={field.name} className="text-[11px] cursor-pointer">
                          Open incident on degradation
                        </Label>
                      </div>
                    )}
                  </form.Field>
                </div>

                {selectedType === 'http' && (
                  <div className="space-y-3 pt-2 border-t">
                    <div className="grid grid-cols-2 gap-3">
                      <form.Field name="http_method">
                        {(field) => (
                          <FieldWrapper
                            label="HTTP Method"
                            htmlFor={field.name}
                            invalid={
                              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                            }
                            errors={mergeErrors(
                              field.state.meta.errors,
                              serverFieldErrors[field.name],
                            )}
                          >
                            <select
                              id={field.name}
                              value={field.state.value}
                              onChange={(e) =>
                                field.handleChange(
                                  e.target.value as
                                    'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD',
                                )
                              }
                              className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                            >
                              <option value="GET">GET</option>
                              <option value="POST">POST</option>
                              <option value="PUT">PUT</option>
                              <option value="PATCH">PATCH</option>
                              <option value="DELETE">DELETE</option>
                              <option value="HEAD">HEAD</option>
                            </select>
                          </FieldWrapper>
                        )}
                      </form.Field>

                      <form.Field name="http_accepted_status_codes">
                        {(field) => (
                          <FieldWrapper
                            label="Accepted Status Codes"
                            htmlFor={field.name}
                            invalid={
                              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                            }
                            errors={mergeErrors(
                              field.state.meta.errors,
                              serverFieldErrors[field.name],
                            )}
                          >
                            <Input
                              id={field.name}
                              value={field.state.value}
                              onChange={(e) => field.handleChange(e.target.value)}
                              placeholder="200-299, 301, 302"
                              className="h-8 text-xs font-mono"
                            />
                          </FieldWrapper>
                        )}
                      </form.Field>
                    </div>

                    <form.Field name="http_headers">
                      {(field) => (
                        <FieldWrapper
                          label="Custom Headers (JSON)"
                          htmlFor={field.name}
                          invalid={
                            field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                          }
                          errors={mergeErrors(
                            field.state.meta.errors,
                            serverFieldErrors[field.name],
                          )}
                        >
                          <Textarea
                            id={field.name}
                            value={field.state.value}
                            onChange={(e) => field.handleChange(e.target.value)}
                            placeholder={`{\n  "X-Custom-Header": "value"\n}`}
                            className="font-mono text-xs h-16"
                          />
                        </FieldWrapper>
                      )}
                    </form.Field>

                    <div className="flex flex-wrap items-center gap-4 pt-1">
                      <form.Field name="http_follow_redirects">
                        {(field) => (
                          <div className="flex items-center space-x-2">
                            <Checkbox
                              id={field.name}
                              checked={field.state.value}
                              onCheckedChange={(val) => field.handleChange(Boolean(val))}
                            />
                            <Label htmlFor={field.name} className="text-[11px] cursor-pointer">
                              Follow Redirects
                            </Label>
                          </div>
                        )}
                      </form.Field>

                      <form.Field name="http_verify_tls">
                        {(field) => (
                          <div className="flex items-center space-x-2">
                            <Checkbox
                              id={field.name}
                              checked={field.state.value}
                              onCheckedChange={(val) => field.handleChange(Boolean(val))}
                            />
                            <Label htmlFor={field.name} className="text-[11px] cursor-pointer">
                              Verify TLS
                            </Label>
                          </div>
                        )}
                      </form.Field>

                      <form.Subscribe selector={(state) => state.values.http_follow_redirects}>
                        {(followRedirects) =>
                          followRedirects ? (
                            <form.Field name="http_max_redirects">
                              {(field) => (
                                <div className="flex items-center space-x-1.5 ml-auto">
                                  <Label htmlFor={field.name} className="text-[11px]">
                                    Max:
                                  </Label>
                                  <Input
                                    id={field.name}
                                    type="number"
                                    value={field.state.value}
                                    onChange={(e) => field.handleChange(Number(e.target.value))}
                                    className="h-7 w-16 text-xs font-mono"
                                  />
                                </div>
                              )}
                            </form.Field>
                          ) : null
                        }
                      </form.Subscribe>
                    </div>

                    <form.Subscribe selector={(state) => state.values.http_method}>
                      {(method) =>
                        method !== 'GET' && method !== 'HEAD' ? (
                          <div className="space-y-2">
                            <form.Field name="http_body_type">
                              {(field) => (
                                <FieldWrapper
                                  label="Body Type"
                                  htmlFor={field.name}
                                  invalid={
                                    field.state.meta.errors.length > 0 ||
                                    !!serverFieldErrors[field.name]
                                  }
                                  errors={mergeErrors(
                                    field.state.meta.errors,
                                    serverFieldErrors[field.name],
                                  )}
                                >
                                  <select
                                    id={field.name}
                                    value={field.state.value}
                                    onChange={(e) =>
                                      field.handleChange(e.target.value as 'none' | 'json' | 'raw')
                                    }
                                    className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                                  >
                                    <option value="none">None</option>
                                    <option value="json">JSON</option>
                                    <option value="raw">Raw</option>
                                  </select>
                                </FieldWrapper>
                              )}
                            </form.Field>

                            <form.Subscribe selector={(state) => state.values.http_body_type}>
                              {(bodyType) =>
                                bodyType !== 'none' ? (
                                  <form.Field name="http_body">
                                    {(field) => (
                                      <FieldWrapper
                                        label="Request Body"
                                        htmlFor={field.name}
                                        invalid={
                                          field.state.meta.errors.length > 0 ||
                                          !!serverFieldErrors[field.name]
                                        }
                                        errors={mergeErrors(
                                          field.state.meta.errors,
                                          serverFieldErrors[field.name],
                                        )}
                                      >
                                        <Textarea
                                          id={field.name}
                                          value={field.state.value}
                                          onChange={(e) => field.handleChange(e.target.value)}
                                          placeholder={`{\n  "check": "ping"\n}`}
                                          className="font-mono text-xs h-20"
                                        />
                                      </FieldWrapper>
                                    )}
                                  </form.Field>
                                ) : null
                              }
                            </form.Subscribe>
                          </div>
                        ) : null
                      }
                    </form.Subscribe>

                    {/* Authentication Config */}
                    <div className="p-2.5 border rounded bg-muted/20 space-y-2">
                      <form.Field name="auth_type">
                        {(field) => (
                          <FieldWrapper
                            label="Authentication"
                            htmlFor={field.name}
                            invalid={
                              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name]
                            }
                            errors={mergeErrors(
                              field.state.meta.errors,
                              serverFieldErrors[field.name],
                            )}
                          >
                            <select
                              id={field.name}
                              value={field.state.value}
                              onChange={(e) =>
                                field.handleChange(
                                  e.target.value as 'none' | 'bearer' | 'api_key' | 'basic',
                                )
                              }
                              className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs font-semibold"
                            >
                              <option value="none">None</option>
                              <option value="bearer">Bearer Token</option>
                              <option value="api_key">API Key</option>
                              <option value="basic">Basic Auth</option>
                            </select>
                          </FieldWrapper>
                        )}
                      </form.Field>

                      {isEditing && Boolean(monitor?.authConfig) && (
                        <p className="text-[11px] text-muted-foreground italic">
                          Leave blank to keep existing secret
                        </p>
                      )}

                      <form.Subscribe selector={(state) => state.values.auth_type}>
                        {(currentAuthType) => (
                          <>
                            {currentAuthType === 'bearer' && (
                              <form.Field name="auth_bearer_token">
                                {(field) => (
                                  <FieldWrapper
                                    label="Token"
                                    htmlFor={field.name}
                                    invalid={
                                      field.state.meta.errors.length > 0 ||
                                      !!serverFieldErrors[field.name]
                                    }
                                    errors={mergeErrors(
                                      field.state.meta.errors,
                                      serverFieldErrors[field.name],
                                    )}
                                  >
                                    <Input
                                      id={field.name}
                                      type="password"
                                      value={field.state.value}
                                      onChange={(e) => field.handleChange(e.target.value)}
                                      placeholder={
                                        isEditing &&
                                        Boolean(monitor?.authConfig) &&
                                        currentAuthType === initialAuthType
                                          ? SECRET_MASK
                                          : 'Enter bearer token'
                                      }
                                      className="h-8 text-xs font-mono"
                                    />
                                  </FieldWrapper>
                                )}
                              </form.Field>
                            )}

                            {currentAuthType === 'api_key' && (
                              <div className="grid grid-cols-3 gap-2">
                                <form.Field name="auth_api_key_name">
                                  {(field) => (
                                    <FieldWrapper
                                      label="Key Name"
                                      htmlFor={field.name}
                                      invalid={
                                        field.state.meta.errors.length > 0 ||
                                        !!serverFieldErrors[field.name]
                                      }
                                      errors={mergeErrors(
                                        field.state.meta.errors,
                                        serverFieldErrors[field.name],
                                      )}
                                    >
                                      <Input
                                        id={field.name}
                                        value={field.state.value}
                                        onChange={(e) => field.handleChange(e.target.value)}
                                        placeholder="X-API-Key"
                                        className="h-8 text-xs"
                                      />
                                    </FieldWrapper>
                                  )}
                                </form.Field>

                                <form.Field name="auth_api_key_value">
                                  {(field) => (
                                    <FieldWrapper
                                      label="Key Value"
                                      htmlFor={field.name}
                                      invalid={
                                        field.state.meta.errors.length > 0 ||
                                        !!serverFieldErrors[field.name]
                                      }
                                      errors={mergeErrors(
                                        field.state.meta.errors,
                                        serverFieldErrors[field.name],
                                      )}
                                    >
                                      <Input
                                        id={field.name}
                                        type="password"
                                        value={field.state.value}
                                        onChange={(e) => field.handleChange(e.target.value)}
                                        placeholder={
                                          isEditing &&
                                          Boolean(monitor?.authConfig) &&
                                          currentAuthType === initialAuthType
                                            ? SECRET_MASK
                                            : 'Key secret'
                                        }
                                        className="h-8 text-xs font-mono"
                                      />
                                    </FieldWrapper>
                                  )}
                                </form.Field>

                                <form.Field name="auth_api_key_add_to">
                                  {(field) => (
                                    <FieldWrapper
                                      label="Add To"
                                      htmlFor={field.name}
                                      invalid={
                                        field.state.meta.errors.length > 0 ||
                                        !!serverFieldErrors[field.name]
                                      }
                                      errors={mergeErrors(
                                        field.state.meta.errors,
                                        serverFieldErrors[field.name],
                                      )}
                                    >
                                      <select
                                        id={field.name}
                                        value={field.state.value}
                                        onChange={(e) =>
                                          field.handleChange(e.target.value as 'header' | 'query')
                                        }
                                        className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                                      >
                                        <option value="header">Header</option>
                                        <option value="query">Query Param</option>
                                      </select>
                                    </FieldWrapper>
                                  )}
                                </form.Field>
                              </div>
                            )}

                            {currentAuthType === 'basic' && (
                              <div className="grid grid-cols-2 gap-2">
                                <form.Field name="auth_basic_username">
                                  {(field) => (
                                    <FieldWrapper
                                      label="Username"
                                      htmlFor={field.name}
                                      invalid={
                                        field.state.meta.errors.length > 0 ||
                                        !!serverFieldErrors[field.name]
                                      }
                                      errors={mergeErrors(
                                        field.state.meta.errors,
                                        serverFieldErrors[field.name],
                                      )}
                                    >
                                      <Input
                                        id={field.name}
                                        value={field.state.value}
                                        onChange={(e) => field.handleChange(e.target.value)}
                                        placeholder="admin"
                                        className="h-8 text-xs"
                                      />
                                    </FieldWrapper>
                                  )}
                                </form.Field>

                                <form.Field name="auth_basic_password">
                                  {(field) => (
                                    <FieldWrapper
                                      label="Password"
                                      htmlFor={field.name}
                                      invalid={
                                        field.state.meta.errors.length > 0 ||
                                        !!serverFieldErrors[field.name]
                                      }
                                      errors={mergeErrors(
                                        field.state.meta.errors,
                                        serverFieldErrors[field.name],
                                      )}
                                    >
                                      <Input
                                        id={field.name}
                                        type="password"
                                        value={field.state.value}
                                        onChange={(e) => field.handleChange(e.target.value)}
                                        placeholder={
                                          isEditing &&
                                          Boolean(monitor?.authConfig) &&
                                          currentAuthType === initialAuthType
                                            ? SECRET_MASK
                                            : 'Password'
                                        }
                                        className="h-8 text-xs font-mono"
                                      />
                                    </FieldWrapper>
                                  )}
                                </form.Field>
                              </div>
                            )}
                          </>
                        )}
                      </form.Subscribe>
                    </div>

                    {/* Assertion Builder */}
                    <div className="pt-2 border-t">
                      <AssertionBuilder assertions={assertions} onChange={setAssertions} />
                    </div>
                  </div>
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
