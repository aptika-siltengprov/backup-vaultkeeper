import { z } from 'zod'
import type { CreateUptimeMonitorInput, MonitorType, UptimeMonitor } from '@/features/uptime/types'

export interface BuilderAssertion {
  type: 'status_code' | 'keyword_present' | 'keyword_absent' | 'regex' | 'header' | 'jsonpath'
  value?: string
  key?: string
  operator?: string
  path?: string
}

export const SECRET_MASK = '••••••••'

export type DnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS'

export const monitorFormSchema = z.object({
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
  timeout_ms: z
    .number()
    .int()
    .min(100, 'Timeout must be at least 100ms')
    .max(60000, 'Timeout cannot exceed 60000ms'),
  retry_attempts: z
    .number()
    .int()
    .min(0, 'Retry attempts cannot be negative')
    .max(10, 'Retry attempts cannot exceed 10'),
  retry_interval_ms: z.number().int().min(500, 'Retry interval must be at least 500ms').max(60000),
  failure_threshold: z.number().int().min(1, 'Failure threshold must be at least 1').max(20),
  degraded_threshold_ms: z.string(),
  incident_on_degraded: z.boolean(),
  http_method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']),
  http_accepted_status_codes: z.string(),
  http_headers: z.string(),
  http_follow_redirects: z.boolean(),
  http_max_redirects: z.number().int().min(0).max(50),
  http_verify_tls: z.boolean(),
  http_body_type: z.enum(['none', 'json', 'raw']),
  http_body: z.string(),
  auth_type: z.enum(['none', 'bearer', 'api_key', 'basic']),
  auth_bearer_token: z.string(),
  auth_api_key_name: z.string(),
  auth_api_key_value: z.string(),
  auth_api_key_add_to: z.enum(['header', 'query']),
  auth_basic_username: z.string(),
  auth_basic_password: z.string(),
})

export type MonitorFormValues = z.infer<typeof monitorFormSchema>

export interface FormDefaults {
  defaultProjectId?: number
  defaultServiceId?: number
}

export function resolveInitialAuthType(
  monitor?: UptimeMonitor | null,
): 'none' | 'bearer' | 'api_key' | 'basic' {
  if (monitor?.authType) {
    return monitor.authType
  }
  if (monitor?.authConfig && typeof monitor.authConfig.type === 'string') {
    return monitor.authConfig.type as 'none' | 'bearer' | 'api_key' | 'basic'
  }
  if (monitor?.authConfig) {
    return 'bearer'
  }
  return 'none'
}

export function toDefaultAssertions(monitor?: UptimeMonitor | null): BuilderAssertion[] {
  if (!monitor?.assertions) {
    return []
  }
  return monitor.assertions.map((a) => ({
    type: (a.type as BuilderAssertion['type']) ?? 'status_code',
    value: a.value !== undefined ? String(a.value) : undefined,
    key: a.key,
    operator: a.operator,
    path: a.path,
  }))
}

export function toDefaultTags(monitor?: UptimeMonitor | null): string[] {
  return monitor?.tags ?? []
}

export function toDefaultFormValues(
  monitor?: UptimeMonitor | null,
  defaults?: FormDefaults,
): MonitorFormValues {
  const initialAuthType = resolveInitialAuthType(monitor)
  return {
    projectId: defaults?.defaultProjectId ?? monitor?.projectId ?? 0,
    serviceId: defaults?.defaultServiceId ?? monitor?.serviceId ?? 0,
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
    timeout_ms:
      monitor?.timeoutMs ?? (monitor?.timeoutSeconds ? monitor.timeoutSeconds * 1000 : 10000),
    retry_attempts: monitor?.retryAttempts ?? 1,
    retry_interval_ms: monitor?.retryIntervalMs ?? 5000,
    failure_threshold: monitor?.failureThreshold ?? 2,
    degraded_threshold_ms:
      monitor?.degradedThresholdMs !== null && monitor?.degradedThresholdMs !== undefined
        ? String(monitor.degradedThresholdMs)
        : '',
    incident_on_degraded: monitor?.incidentOnDegraded ?? false,
    http_method: (monitor?.httpMethod ?? 'GET') as
      'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD',
    http_accepted_status_codes:
      monitor?.httpAcceptedStatusCodes ??
      (monitor?.expectedStatusCode ? String(monitor.expectedStatusCode) : '200-299'),
    http_headers: monitor?.httpHeaders
      ? JSON.stringify(monitor.httpHeaders, null, 2)
      : monitor?.requestHeaders
        ? JSON.stringify(monitor.requestHeaders, null, 2)
        : '',
    http_follow_redirects: monitor?.httpFollowRedirects ?? true,
    http_max_redirects: monitor?.httpMaxRedirects ?? 10,
    http_verify_tls: monitor?.httpVerifyTls ?? true,
    http_body_type: (monitor?.httpBodyType as 'none' | 'json' | 'raw') ?? 'none',
    http_body: monitor?.requestBody ?? '',
    auth_type: initialAuthType,
    auth_bearer_token: '',
    auth_api_key_name:
      (monitor?.authConfig?.header_name as string) ??
      (monitor?.authConfig?.query_param_name as string) ??
      '',
    auth_api_key_value: '',
    auth_api_key_add_to: (monitor?.authConfig?.query_param_name ||
    monitor?.authConfig?.add_to === 'query'
      ? 'query'
      : 'header') as 'header' | 'query',
    auth_basic_username: (monitor?.authConfig?.username as string) ?? '',
    auth_basic_password: '',
  }
}

export function toInitialMonitorState(
  monitor?: UptimeMonitor | null,
  defaults?: FormDefaults,
): {
  formValues: MonitorFormValues
  assertions: BuilderAssertion[]
  tags: string[]
} {
  return {
    formValues: toDefaultFormValues(monitor, defaults),
    assertions: toDefaultAssertions(monitor),
    tags: toDefaultTags(monitor),
  }
}

export interface ToMonitorPayloadOptions {
  values: MonitorFormValues
  selectedType: MonitorType
  assertions: BuilderAssertion[]
  tags: string[]
  isEditing?: boolean
  monitor?: UptimeMonitor | null
}

export type MonitorPayloadResult =
  | { success: true; payload: CreateUptimeMonitorInput }
  | { success: false; fieldErrors: Record<string, string[]> }

export function toMonitorPayload(options: ToMonitorPayloadOptions): MonitorPayloadResult {
  const { values, selectedType, assertions, tags, isEditing = false, monitor = null } = options
  const initialAuthType = resolveInitialAuthType(monitor)
  const canUseMask =
    isEditing && Boolean(monitor?.authConfig) && values.auth_type === initialAuthType

  let authConfigPayload: Record<string, unknown> | null = null
  if (values.auth_type === 'bearer') {
    const secretToken = values.auth_bearer_token.trim() || (canUseMask ? SECRET_MASK : '')
    if (secretToken) {
      authConfigPayload = { token: secretToken }
    }
  } else if (values.auth_type === 'api_key') {
    const secretVal = values.auth_api_key_value.trim() || (canUseMask ? SECRET_MASK : '')
    if (values.auth_api_key_add_to === 'header') {
      authConfigPayload = {
        header_name: values.auth_api_key_name.trim() || 'X-API-Key',
        header_value: secretVal,
      }
    } else {
      authConfigPayload = {
        query_param_name: values.auth_api_key_name.trim() || 'api_key',
        query_param_value: secretVal,
      }
    }
  } else if (values.auth_type === 'basic') {
    const secretPwd = values.auth_basic_password.trim() || (canUseMask ? SECRET_MASK : '')
    authConfigPayload = {
      username: values.auth_basic_username.trim(),
      password: secretPwd,
    }
  }

  let parsedHeaders: Record<string, string> | null = null
  if (values.http_headers.trim()) {
    try {
      const parsed = JSON.parse(values.http_headers.trim())
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return {
          success: false,
          fieldErrors: { http_headers: ['Custom headers must be a valid JSON object'] },
        }
      }
      parsedHeaders = parsed as Record<string, string>
    } catch {
      return {
        success: false,
        fieldErrors: { http_headers: ['Custom headers must be a valid JSON object'] },
      }
    }
  }

  const payload: CreateUptimeMonitorInput = {
    projectId: Number(values.projectId),
    serviceId: Number(values.serviceId),
    name: values.name.trim(),
    type: selectedType,
    critical: Boolean(values.critical),
    environment: values.environment.trim() || null,
    interval_seconds: Number(values.interval_seconds),
    timeout_ms: Number(values.timeout_ms),
    retry_attempts: Number(values.retry_attempts),
    retry_interval_ms: Number(values.retry_interval_ms),
    failure_threshold: Number(values.failure_threshold),
    degraded_threshold_ms: values.degraded_threshold_ms.trim()
      ? Number(values.degraded_threshold_ms)
      : null,
    incident_on_degraded: Boolean(values.incident_on_degraded),
    tags,
  }

  if (selectedType === 'http') {
    payload.target_url = values.target_url?.trim() || null
    payload.http_method = values.http_method
    payload.http_headers = parsedHeaders
    payload.http_body_type = values.http_body_type
    payload.http_body = values.http_body.trim() || null
    payload.http_accepted_status_codes = values.http_accepted_status_codes.trim() || '200-299'
    payload.http_follow_redirects = values.http_follow_redirects
    payload.http_max_redirects = Number(values.http_max_redirects)
    payload.http_verify_tls = values.http_verify_tls
    payload.auth_type = values.auth_type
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
    payload.target_host = values.target_host?.trim() || null
    payload.target_port = values.target_port ? Number(values.target_port) : null
  } else if (selectedType === 'dns') {
    payload.target_host = values.target_host?.trim() || null
    payload.dns_record_type = values.dns_record_type
    payload.dns_expected_value = values.dns_expected_value?.trim() || null
  } else if (selectedType === 'ssl') {
    payload.target_host = values.target_host?.trim() || null
    payload.target_port = values.target_port ? Number(values.target_port) : 443
    payload.ssl_warn_days = Number(values.ssl_warn_days) || 14
  }

  return { success: true, payload }
}
