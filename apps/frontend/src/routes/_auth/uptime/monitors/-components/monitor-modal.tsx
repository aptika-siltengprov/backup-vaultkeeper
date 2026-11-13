import * as React from 'react'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import { z } from 'zod'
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
type DnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS'

const monitorFormSchema = z.object({
  projectId: z.number().int().positive('Project is required'),
  serviceId: z.number().int().positive('Service is required'),
  name: z.string().trim().min(1, 'Name is required').max(100),
  type: z.enum(['http', 'tcp', 'dns', 'ssl']),
  critical: z.boolean(),
  environment: z.string().trim().max(50),
  interval_seconds: z.number().int().min(30, 'Interval must be at least 30s'),
  target_url: z.string(),
  target_host: z.string(),
  target_port: z.string(),
  dns_record_type: z.enum(['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS']),
  dns_expected_value: z.string(),
  ssl_warn_days: z.number().int().min(1).max(365),
})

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

  // Advanced fields local state
  const [timeoutMs, setTimeoutMs] = React.useState<number>(
    monitor?.timeoutMs ?? (monitor?.timeoutSeconds ? monitor.timeoutSeconds * 1000 : 10000),
  )
  const [retryAttempts, setRetryAttempts] = React.useState<number>(monitor?.retryAttempts ?? 1)
  const [retryIntervalMs, setRetryIntervalMs] = React.useState<number>(
    monitor?.retryIntervalMs ?? 5000,
  )
  const [failureThreshold, setFailureThreshold] = React.useState<number>(
    monitor?.failureThreshold ?? 2,
  )
  const [degradedThresholdMs, setDegradedThresholdMs] = React.useState<string>(
    monitor?.degradedThresholdMs !== null && monitor?.degradedThresholdMs !== undefined
      ? String(monitor.degradedThresholdMs)
      : '',
  )
  const [incidentOnDegraded, setIncidentOnDegraded] = React.useState<boolean>(
    monitor?.incidentOnDegraded ?? false,
  )

  // HTTP fields local state
  const [httpMethod, setHttpMethod] = React.useState<string>(monitor?.httpMethod ?? 'GET')
  const [httpHeaders, setHttpHeaders] = React.useState<string>(
    monitor?.httpHeaders
      ? JSON.stringify(monitor.httpHeaders, null, 2)
      : monitor?.requestHeaders
        ? JSON.stringify(monitor.requestHeaders, null, 2)
        : '',
  )
  const [httpBodyType, setHttpBodyType] = React.useState<'none' | 'json' | 'raw'>(
    (monitor?.httpBodyType as 'none' | 'json' | 'raw') ?? 'none',
  )
  const [httpBody, setHttpBody] = React.useState<string>(monitor?.requestBody ?? '')
  const [httpAcceptedStatusCodes, setHttpAcceptedStatusCodes] = React.useState<string>(
    monitor?.httpAcceptedStatusCodes ??
      (monitor?.expectedStatusCode ? String(monitor.expectedStatusCode) : '200-299'),
  )
  const [httpFollowRedirects, setHttpFollowRedirects] = React.useState<boolean>(
    monitor?.httpFollowRedirects ?? true,
  )
  const [httpMaxRedirects, setHttpMaxRedirects] = React.useState<number>(
    monitor?.httpMaxRedirects ?? 10,
  )
  const [httpVerifyTls, setHttpVerifyTls] = React.useState<boolean>(monitor?.httpVerifyTls ?? true)

  // Auth fields
  const initialAuthType = (monitor?.authType ??
    (monitor?.authConfig && typeof monitor.authConfig.type === 'string'
      ? monitor.authConfig.type
      : monitor?.authConfig
        ? 'bearer'
        : 'none')) as 'none' | 'bearer' | 'api_key' | 'basic'
  const [authType, setAuthType] = React.useState<'none' | 'bearer' | 'api_key' | 'basic'>(
    initialAuthType,
  )
  const [authBearerToken, setAuthBearerToken] = React.useState<string>('')
  const [authApiKeyName, setAuthApiKeyName] = React.useState<string>(
    (monitor?.authConfig?.header_name as string) ??
      (monitor?.authConfig?.query_param_name as string) ??
      (monitor?.authConfig?.name as string) ??
      (monitor?.authConfig?.key as string) ??
      '',
  )
  const [authApiKeyValue, setAuthApiKeyValue] = React.useState<string>('')
  const [authApiKeyAddTo, setAuthApiKeyAddTo] = React.useState<'header' | 'query'>(
    monitor?.authConfig?.query_param_name || monitor?.authConfig?.add_to === 'query'
      ? 'query'
      : 'header',
  )
  const [authBasicUsername, setAuthBasicUsername] = React.useState<string>(
    (monitor?.authConfig?.username as string) ?? '',
  )
  const [authBasicPassword, setAuthBasicPassword] = React.useState<string>('')

  // Assertions
  const [assertions, setAssertions] = React.useState<BuilderAssertion[]>(() => {
    if (!monitor?.assertions) return []
    return monitor.assertions.map((a) => ({
      type: (a.type as BuilderAssertion['type']) ?? 'status_code',
      value: a.expected !== undefined ? String(a.expected) : undefined,
      key: a.property,
      operator: a.comparison,
      path: a.property,
    }))
  })

  // Tags
  const [tags, setTags] = React.useState<string[]>(monitor?.tags ?? [])

  const form = useForm({
    defaultValues: {
      projectId: defaultProjectId,
      serviceId: defaultServiceId,
      name: monitor?.name ?? '',
      type: (monitor?.type ?? 'http') as MonitorType,
      critical: monitor?.isCritical ?? true,
      environment: monitor?.environment ?? 'production',
      interval_seconds: monitor?.intervalSeconds ?? 60,
      target_url: monitor?.targetUrl ?? '',
      target_host: monitor?.targetHost ?? '',
      target_port: monitor?.targetPort ? String(monitor.targetPort) : '',
      dns_record_type: (monitor?.dnsRecordType ?? 'A') as DnsRecordType,
      dns_expected_value: monitor?.dnsExpectedValue ?? '',
      ssl_warn_days: monitor?.sslWarnDays ?? 14,
    },
    validators: {
      onChange: monitorFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})
      setIsSubmitting(true)

      try {
        let authConfigPayload: Record<string, unknown> | null = null
        if (authType === 'bearer') {
          if (authBearerToken.trim()) {
            authConfigPayload = { token: authBearerToken.trim() }
          } else if (isEditing && Boolean(monitor?.authConfig)) {
            authConfigPayload = { token: '••••••••' }
          }
        } else if (authType === 'api_key') {
          const secretVal =
            authApiKeyValue.trim() || (isEditing && Boolean(monitor?.authConfig) ? '••••••••' : '')
          if (authApiKeyAddTo === 'header') {
            authConfigPayload = {
              header_name: authApiKeyName.trim() || 'X-API-Key',
              header_value: secretVal,
            }
          } else {
            authConfigPayload = {
              query_param_name: authApiKeyName.trim() || 'api_key',
              query_param_value: secretVal,
            }
          }
        } else if (authType === 'basic') {
          const secretPwd =
            authBasicPassword.trim() ||
            (isEditing && Boolean(monitor?.authConfig) ? '••••••••' : '')
          authConfigPayload = {
            username: authBasicUsername.trim(),
            password: secretPwd,
          }
        }

        if (timeoutMs <= 0 || isNaN(timeoutMs)) {
          setServerFieldErrors({ timeout_ms: ['Timeout must be a positive integer'] })
          setIsSubmitting(false)
          return
        }
        if (retryAttempts < 0 || isNaN(retryAttempts)) {
          setServerFieldErrors({ retry_attempts: ['Retry attempts cannot be negative'] })
          setIsSubmitting(false)
          return
        }
        if (failureThreshold < 1 || isNaN(failureThreshold)) {
          setServerFieldErrors({ failure_threshold: ['Failure threshold must be at least 1'] })
          setIsSubmitting(false)
          return
        }

        let parsedHeaders: Record<string, string> | null = null
        if (httpHeaders.trim()) {
          try {
            parsedHeaders = JSON.parse(httpHeaders.trim())
          } catch {
            setServerError('Custom headers must be a valid JSON object')
            setIsSubmitting(false)
            return
          }
        }

        const payload: Record<string, unknown> = {
          projectId: Number(value.projectId),
          serviceId: Number(value.serviceId),
          name: value.name.trim(),
          type: selectedType,
          critical: Boolean(value.critical),
          environment: value.environment.trim() || null,
          interval_seconds: Number(value.interval_seconds),
          timeout_ms: Number(timeoutMs),
          retry_attempts: Number(retryAttempts),
          retry_interval_ms: Number(retryIntervalMs),
          failure_threshold: Number(failureThreshold),
          degraded_threshold_ms: degradedThresholdMs.trim() ? Number(degradedThresholdMs) : null,
          incident_on_degraded: Boolean(incidentOnDegraded),
          tags,
        }

        if (selectedType === 'http') {
          payload.target_url = value.target_url?.trim() || null
          payload.http_method = httpMethod
          payload.http_headers = parsedHeaders
          payload.http_body_type = httpBodyType
          payload.http_body = httpBody.trim() || null
          payload.http_accepted_status_codes = httpAcceptedStatusCodes.trim() || '200-299'
          payload.http_follow_redirects = httpFollowRedirects
          payload.http_max_redirects = Number(httpMaxRedirects)
          payload.http_verify_tls = httpVerifyTls
          payload.auth_type = authType
          if (authConfigPayload) {
            payload.auth_config = authConfigPayload
          }
          payload.assertions = assertions.map((a) => {
            if (a.type === 'header') {
              return {
                type: 'header',
                key: a.key ?? '',
                value: a.value ?? '',
                operator: a.operator ?? 'equals',
              }
            }
            if (a.type === 'jsonpath') {
              return {
                type: 'jsonpath',
                path: a.path ?? '',
                operator: a.operator ?? 'eq',
                value: a.value,
              }
            }
            return { type: a.type, value: a.value ?? '' }
          })
        } else if (selectedType === 'tcp') {
          payload.target_host = value.target_host?.trim() || null
          payload.target_port = value.target_port ? Number(value.target_port) : null
        } else if (selectedType === 'dns') {
          payload.target_host = value.target_host?.trim() || null
          payload.dns_record_type = value.dns_record_type
          payload.dns_expected_value = value.dns_expected_value?.trim() || null
        } else if (selectedType === 'ssl') {
          payload.target_host = value.target_host?.trim() || null
          payload.target_port = value.target_port ? Number(value.target_port) : 443
          payload.ssl_warn_days = Number(value.ssl_warn_days) || 14
        }

        const res =
          isEditing && monitor
            ? await updateUptimeMonitor(monitor.id, payload)
            : await createUptimeMonitor(payload)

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
                  <FieldWrapper
                    label="Timeout (ms)"
                    htmlFor="timeout_ms"
                    invalid={!!serverFieldErrors.timeout_ms}
                    errors={mergeErrors([], serverFieldErrors.timeout_ms)}
                  >
                    <Input
                      id="timeout_ms"
                      type="number"
                      value={timeoutMs}
                      onChange={(e) => setTimeoutMs(Number(e.target.value))}
                      className="h-8 text-xs"
                    />
                  </FieldWrapper>
                  <FieldWrapper
                    label="Retry Attempts"
                    htmlFor="retry_attempts"
                    invalid={!!serverFieldErrors.retry_attempts}
                    errors={mergeErrors([], serverFieldErrors.retry_attempts)}
                  >
                    <Input
                      id="retry_attempts"
                      type="number"
                      value={retryAttempts}
                      onChange={(e) => setRetryAttempts(Number(e.target.value))}
                      className="h-8 text-xs"
                    />
                  </FieldWrapper>
                  <FieldWrapper
                    label="Retry Gap (ms)"
                    htmlFor="retry_interval_ms"
                    invalid={!!serverFieldErrors.retry_interval_ms}
                    errors={mergeErrors([], serverFieldErrors.retry_interval_ms)}
                  >
                    <Input
                      id="retry_interval_ms"
                      type="number"
                      value={retryIntervalMs}
                      onChange={(e) => setRetryIntervalMs(Number(e.target.value))}
                      className="h-8 text-xs"
                    />
                  </FieldWrapper>
                  <FieldWrapper
                    label="Fail Threshold"
                    htmlFor="failure_threshold"
                    invalid={!!serverFieldErrors.failure_threshold}
                    errors={mergeErrors([], serverFieldErrors.failure_threshold)}
                  >
                    <Input
                      id="failure_threshold"
                      type="number"
                      value={failureThreshold}
                      onChange={(e) => setFailureThreshold(Number(e.target.value))}
                      className="h-8 text-xs"
                    />
                  </FieldWrapper>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <FieldWrapper
                    label="Degraded Latency Threshold (ms)"
                    htmlFor="degraded_threshold_ms"
                    invalid={!!serverFieldErrors.degraded_threshold_ms}
                    errors={mergeErrors([], serverFieldErrors.degraded_threshold_ms)}
                  >
                    <Input
                      id="degraded_threshold_ms"
                      value={degradedThresholdMs}
                      placeholder="e.g. 1500"
                      onChange={(e) => setDegradedThresholdMs(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </FieldWrapper>
                  <div className="flex items-center space-x-2 pt-5">
                    <Checkbox
                      id="incident_on_degraded"
                      checked={incidentOnDegraded}
                      onCheckedChange={(val) => setIncidentOnDegraded(Boolean(val))}
                    />
                    <Label htmlFor="incident_on_degraded" className="text-[11px] cursor-pointer">
                      Open incident on degradation
                    </Label>
                  </div>
                </div>

                {selectedType === 'http' && (
                  <div className="space-y-3 pt-2 border-t">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label htmlFor="http_method" className="text-[11px]">
                          HTTP Method
                        </Label>
                        <select
                          id="http_method"
                          value={httpMethod}
                          onChange={(e) => setHttpMethod(e.target.value)}
                          className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                        >
                          <option value="GET">GET</option>
                          <option value="POST">POST</option>
                          <option value="PUT">PUT</option>
                          <option value="PATCH">PATCH</option>
                          <option value="DELETE">DELETE</option>
                          <option value="HEAD">HEAD</option>
                        </select>
                      </div>

                      <div>
                        <Label htmlFor="http_accepted_status_codes" className="text-[11px]">
                          Accepted Status Codes
                        </Label>
                        <Input
                          id="http_accepted_status_codes"
                          value={httpAcceptedStatusCodes}
                          onChange={(e) => setHttpAcceptedStatusCodes(e.target.value)}
                          placeholder="200-299, 301, 302"
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="http_headers" className="text-[11px]">
                        Custom Headers (JSON)
                      </Label>
                      <Textarea
                        id="http_headers"
                        value={httpHeaders}
                        onChange={(e) => setHttpHeaders(e.target.value)}
                        placeholder={`{\n  "X-Custom-Header": "value"\n}`}
                        className="font-mono text-xs h-16"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="http_follow_redirects"
                          checked={httpFollowRedirects}
                          onCheckedChange={(val) => setHttpFollowRedirects(Boolean(val))}
                        />
                        <Label
                          htmlFor="http_follow_redirects"
                          className="text-[11px] cursor-pointer"
                        >
                          Follow Redirects
                        </Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="http_verify_tls"
                          checked={httpVerifyTls}
                          onCheckedChange={(val) => setHttpVerifyTls(Boolean(val))}
                        />
                        <Label htmlFor="http_verify_tls" className="text-[11px] cursor-pointer">
                          Verify TLS
                        </Label>
                      </div>
                      {httpFollowRedirects && (
                        <div className="flex items-center space-x-1.5 ml-auto">
                          <Label htmlFor="http_max_redirects" className="text-[11px]">
                            Max:
                          </Label>
                          <Input
                            id="http_max_redirects"
                            type="number"
                            value={httpMaxRedirects}
                            onChange={(e) => setHttpMaxRedirects(Number(e.target.value))}
                            className="h-7 w-16 text-xs"
                          />
                        </div>
                      )}
                    </div>
                    {httpMethod !== 'GET' && httpMethod !== 'HEAD' && (
                      <div className="space-y-2">
                        <div>
                          <Label htmlFor="http_body_type" className="text-[11px]">
                            Body Type
                          </Label>
                          <select
                            id="http_body_type"
                            value={httpBodyType}
                            onChange={(e) =>
                              setHttpBodyType(e.target.value as 'none' | 'json' | 'raw')
                            }
                            className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                          >
                            <option value="none">None</option>
                            <option value="json">JSON</option>
                            <option value="raw">Raw</option>
                          </select>
                        </div>
                        {httpBodyType !== 'none' && (
                          <div>
                            <Label htmlFor="http_body" className="text-[11px]">
                              Request Body
                            </Label>
                            <Textarea
                              id="http_body"
                              value={httpBody}
                              onChange={(e) => setHttpBody(e.target.value)}
                              placeholder={`{\n  "check": "ping"\n}`}
                              className="font-mono text-xs h-20"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Authentication Config */}
                    <div className="p-2.5 border rounded bg-muted/20 space-y-2">
                      <Label htmlFor="auth_type" className="text-[11px] font-semibold">
                        Authentication
                      </Label>
                      <select
                        id="auth_type"
                        value={authType}
                        onChange={(e) =>
                          setAuthType(e.target.value as 'none' | 'bearer' | 'api_key' | 'basic')
                        }
                        className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="none">None</option>
                        <option value="bearer">Bearer Token</option>
                        <option value="api_key">API Key</option>
                        <option value="basic">Basic Auth</option>
                      </select>

                      {isEditing && Boolean(monitor?.authConfig) && (
                        <p className="text-[11px] text-muted-foreground italic">
                          Leave blank to keep existing secret
                        </p>
                      )}

                      {authType === 'bearer' && (
                        <div>
                          <Label htmlFor="auth_token" className="text-[11px]">
                            Token
                          </Label>
                          <Input
                            id="auth_token"
                            type="password"
                            value={authBearerToken}
                            onChange={(e) => setAuthBearerToken(e.target.value)}
                            placeholder={
                              isEditing && Boolean(monitor?.authConfig)
                                ? '••••••••'
                                : 'Enter bearer token'
                            }
                            className="h-8 text-xs font-mono"
                          />
                        </div>
                      )}

                      {authType === 'api_key' && (
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <Label htmlFor="auth_api_key_name" className="text-[11px]">
                              Key Name
                            </Label>
                            <Input
                              id="auth_api_key_name"
                              value={authApiKeyName}
                              onChange={(e) => setAuthApiKeyName(e.target.value)}
                              placeholder="X-API-Key"
                              className="h-8 text-xs"
                            />
                          </div>
                          <div>
                            <Label htmlFor="auth_api_key_val" className="text-[11px]">
                              Key Value
                            </Label>
                            <Input
                              id="auth_api_key_val"
                              type="password"
                              value={authApiKeyValue}
                              onChange={(e) => setAuthApiKeyValue(e.target.value)}
                              placeholder={
                                isEditing && Boolean(monitor?.authConfig)
                                  ? '••••••••'
                                  : 'Key secret'
                              }
                              className="h-8 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <Label htmlFor="auth_api_key_add_to" className="text-[11px]">
                              Add To
                            </Label>
                            <select
                              id="auth_api_key_add_to"
                              value={authApiKeyAddTo}
                              onChange={(e) =>
                                setAuthApiKeyAddTo(e.target.value as 'header' | 'query')
                              }
                              className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                            >
                              <option value="header">Header</option>
                              <option value="query">Query Param</option>
                            </select>
                          </div>
                        </div>
                      )}

                      {authType === 'basic' && (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Label htmlFor="auth_basic_user" className="text-[11px]">
                              Username
                            </Label>
                            <Input
                              id="auth_basic_user"
                              value={authBasicUsername}
                              onChange={(e) => setAuthBasicUsername(e.target.value)}
                              placeholder="admin"
                              className="h-8 text-xs"
                            />
                          </div>
                          <div>
                            <Label htmlFor="auth_basic_pass" className="text-[11px]">
                              Password
                            </Label>
                            <Input
                              id="auth_basic_pass"
                              type="password"
                              value={authBasicPassword}
                              onChange={(e) => setAuthBasicPassword(e.target.value)}
                              placeholder={
                                isEditing && Boolean(monitor?.authConfig) ? '••••••••' : 'Password'
                              }
                              className="h-8 text-xs font-mono"
                            />
                          </div>
                        </div>
                      )}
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
