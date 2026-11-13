import { z } from 'zod'

export const MonitorState = z.enum(['UP', 'DEGRADED', 'DOWN', 'UNKNOWN', 'PAUSED'])
export type MonitorState = z.infer<typeof MonitorState>

// Schema for creating a project
export const createProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required')
    .max(100, 'Slug must be at most 100 characters')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .nullable(),
})
export type CreateProjectInput = z.infer<typeof createProjectSchema>

// Schema for updating a project
export const updateProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters')
    .optional(),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required')
    .max(100, 'Slug must be at most 100 characters')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens')
    .optional(),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .nullable(),
})
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>

// Schema for creating a service
export const createServiceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .nullable(),
})
export type CreateServiceInput = z.infer<typeof createServiceSchema>

// Schema for updating a service
export const updateServiceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters')
    .optional(),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .nullable(),
})
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>

export interface ServiceRecord {
  id: number
  project_id: number
  name: string
  description: string | null
  health_state: MonitorState
  created_at: string
  updated_at: string
}

export interface ProjectRecord {
  id: number
  name: string
  slug: string
  description: string | null
  health_state: MonitorState
  services?: ServiceRecord[]
  services_count?: number
  monitors_count?: number
  created_at: string
  updated_at: string
}

export const MonitorType = z.enum(['http', 'tcp', 'dns', 'ssl'])
export type MonitorType = z.infer<typeof MonitorType>

export const HttpBodyType = z.enum(['none', 'json', 'raw'])
export type HttpBodyType = z.infer<typeof HttpBodyType>

export const AuthType = z.enum(['none', 'bearer', 'api_key', 'basic'])
export type AuthType = z.infer<typeof AuthType>

export const DnsRecordType = z.enum(['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS'])
export type DnsRecordType = z.infer<typeof DnsRecordType>

// Assertion Schemas
export const assertionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('status_code'),
    value: z.string().trim().min(1, 'Status code rule is required'),
  }),
  z.object({
    type: z.literal('keyword_present'),
    value: z.string().min(1, 'Keyword is required'),
  }),
  z.object({
    type: z.literal('keyword_absent'),
    value: z.string().min(1, 'Keyword is required'),
  }),
  z
    .object({
      type: z.literal('regex'),
      value: z.string().min(1, 'Regex pattern is required'),
    })
    .refine(
      (val) => {
        try {
          new RegExp(val.value)
          return true
        } catch {
          return false
        }
      },
      { message: 'Invalid regular expression' },
    ),
  z.object({
    type: z.literal('header'),
    key: z.string().trim().min(1, 'Header key is required'),
    value: z.string(),
    operator: z.enum(['equals', 'contains']).optional().default('equals'),
  }),
  z.object({
    type: z.literal('jsonpath'),
    path: z.string().trim().min(1, 'JSONPath is required'),
    operator: z.enum(['eq', 'neq', 'contains', 'gt', 'lt', 'exists']),
    value: z.unknown().optional(),
  }),
])
export type Assertion = z.infer<typeof assertionSchema>

export const authConfigSchema = z.record(z.string(), z.unknown())
export type AuthConfig = Record<string, unknown>

function isValidHost(host: string): boolean {
  if (!host || host.includes('://') || host.includes('/')) return false
  return true
}

// Create Monitor Schema
export const createMonitorSchema = z
  .object({
    projectId: z.number().int().positive().optional(),
    project_id: z.number().int().positive().optional(),
    serviceId: z.number().int().positive().optional(),
    service_id: z.number().int().positive().optional(),
    name: z.string().trim().min(1, 'Name is required').max(100),
    type: MonitorType,
    critical: z.boolean().optional().default(true),
    environment: z.string().trim().max(50).optional().nullable(),
    interval_seconds: z
      .number()
      .int()
      .min(30, 'Interval must be at least 30 seconds')
      .optional()
      .default(60),
    timeout_ms: z
      .number()
      .int()
      .positive('Timeout must be positive')
      .max(300000)
      .optional()
      .default(10000),
    retry_attempts: z.number().int().min(0).max(10).optional().default(1),
    retry_interval_ms: z.number().int().min(0).max(60000).optional().default(5000),
    failure_threshold: z.number().int().min(1).max(50).optional().default(2),
    degraded_threshold_ms: z.number().int().positive().optional().nullable(),
    incident_on_degraded: z.boolean().optional().default(false),
    tags: z.array(z.string().trim().min(1)).optional().default([]),

    // HTTP fields
    target_url: z.string().trim().optional().nullable(),
    http_method: z
      .enum(['GET', 'POST', 'PUT', 'PATCH', 'HEAD', 'DELETE'])
      .optional()
      .default('GET'),
    http_headers: z.record(z.string(), z.string()).optional().nullable(),
    http_body_type: HttpBodyType.optional().default('none'),
    http_body: z.string().optional().nullable(),
    http_accepted_status_codes: z.string().trim().optional().default('200-299'),
    http_follow_redirects: z.boolean().optional().default(true),
    http_max_redirects: z.number().int().min(0).max(50).optional().default(10),
    http_verify_tls: z.boolean().optional().default(true),
    auth_type: AuthType.optional().default('none'),
    auth_config: authConfigSchema.optional().nullable(),
    assertions: z.array(assertionSchema).optional().default([]),

    // TCP / Host fields
    target_host: z.string().trim().optional().nullable(),
    target_port: z.number().int().min(1).max(65535).optional().nullable(),

    // DNS fields
    dns_record_type: DnsRecordType.optional().default('A'),
    dns_expected_value: z.string().trim().optional().nullable(),

    // SSL fields
    ssl_warn_days: z.number().int().min(1).max(365).optional().default(14),
  })
  .superRefine((data, ctx) => {
    const pid = data.projectId ?? data.project_id
    if (!pid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Project ID is required',
        path: ['projectId'],
      })
    }
    const sid = data.serviceId ?? data.service_id
    if (!sid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Service ID is required',
        path: ['serviceId'],
      })
    }

    if (data.type === 'http') {
      if (!data.target_url) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Target URL is required for HTTP monitor',
          path: ['target_url'],
        })
      } else {
        try {
          const u = new URL(data.target_url)
          if (u.protocol !== 'http:' && u.protocol !== 'https:') {
            throw new Error('Invalid protocol')
          }
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Target URL must be a valid HTTP or HTTPS URL',
            path: ['target_url'],
          })
        }
      }
    } else if (data.type === 'tcp') {
      if (!data.target_host || !isValidHost(data.target_host)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Valid target host is required for TCP monitor',
          path: ['target_host'],
        })
      }
      if (!data.target_port) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Target port is required for TCP monitor',
          path: ['target_port'],
        })
      }
    } else if (data.type === 'dns') {
      if (!data.target_host || !isValidHost(data.target_host)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Valid target host is required for DNS monitor',
          path: ['target_host'],
        })
      }
    } else if (data.type === 'ssl') {
      if (!data.target_host || !isValidHost(data.target_host)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Valid target host is required for SSL monitor',
          path: ['target_host'],
        })
      }
    }
  })
export type CreateMonitorInput = z.infer<typeof createMonitorSchema>

// Update Monitor Schema
export const updateMonitorSchema = z
  .object({
    projectId: z.number().int().positive().optional(),
    project_id: z.number().int().positive().optional(),
    serviceId: z.number().int().positive().optional(),
    service_id: z.number().int().positive().optional(),
    name: z.string().trim().min(1, 'Name cannot be empty').max(100).optional(),
    type: z.string().optional(),
    critical: z.boolean().optional(),
    environment: z.string().trim().max(50).optional().nullable(),
    interval_seconds: z.number().int().min(30, 'Interval must be at least 30 seconds').optional(),
    timeout_ms: z.number().int().positive('Timeout must be positive').max(300000).optional(),
    retry_attempts: z.number().int().min(0).max(10).optional(),
    retry_interval_ms: z.number().int().min(0).max(60000).optional(),
    failure_threshold: z.number().int().min(1).max(50).optional(),
    degraded_threshold_ms: z.number().int().positive().optional().nullable(),
    incident_on_degraded: z.boolean().optional(),
    tags: z.array(z.string().trim().min(1)).optional(),

    // HTTP fields
    target_url: z.string().trim().optional().nullable(),
    http_method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'HEAD', 'DELETE']).optional(),
    http_headers: z.record(z.string(), z.string()).optional().nullable(),
    http_body_type: HttpBodyType.optional(),
    http_body: z.string().optional().nullable(),
    http_accepted_status_codes: z.string().trim().optional(),
    http_follow_redirects: z.boolean().optional(),
    http_max_redirects: z.number().int().min(0).max(50).optional(),
    http_verify_tls: z.boolean().optional(),
    auth_type: AuthType.optional(),
    auth_config: authConfigSchema.optional().nullable(),
    assertions: z.array(assertionSchema).optional(),

    // TCP / Host fields
    target_host: z.string().trim().optional().nullable(),
    target_port: z.number().int().min(1).max(65535).optional().nullable(),

    // DNS fields
    dns_record_type: DnsRecordType.optional(),
    dns_expected_value: z.string().trim().optional().nullable(),

    // SSL fields
    ssl_warn_days: z.number().int().min(1).max(365).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.target_url !== undefined && data.target_url !== null) {
      try {
        const u = new URL(data.target_url)
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          throw new Error('Invalid protocol')
        }
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Target URL must be a valid HTTP or HTTPS URL',
          path: ['target_url'],
        })
      }
    }

    if (data.target_host !== undefined && data.target_host !== null) {
      if (!isValidHost(data.target_host)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Valid target host is required (no protocol or path)',
          path: ['target_host'],
        })
      }
    }
  })
export type UpdateMonitorInput = z.infer<typeof updateMonitorSchema>

// Bulk Action Schema
export const bulkMonitorsSchema = z
  .object({
    monitorIds: z.array(z.number().int().positive()).min(1, 'At least one monitor ID is required'),
    action: z.enum(['pause', 'resume', 'delete', 'set_tags']),
    tags: z.array(z.string().trim().min(1)).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.action === 'set_tags' && !Array.isArray(data.tags)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Tags array is required for set_tags action',
        path: ['tags'],
      })
    }
  })
export type BulkMonitorsInput = z.infer<typeof bulkMonitorsSchema>

export interface MonitorRecord {
  id: number
  project_id: number
  service_id: number
  project_name?: string
  service_name?: string
  uptime_pct_24h?: number | null
  name: string
  type: MonitorType
  state: MonitorState
  critical: boolean
  environment: string | null
  interval_seconds: number
  timeout_ms: number
  retry_attempts: number
  retry_interval_ms: number
  failure_threshold: number
  degraded_threshold_ms: number | null
  incident_on_degraded: boolean
  target_url: string | null
  target_host: string | null
  target_port: number | null
  http_method: string
  http_headers?: Record<string, string> | null
  http_body: string | null
  http_body_type: HttpBodyType
  http_accepted_status_codes: string
  http_follow_redirects: boolean
  http_max_redirects: number
  http_verify_tls: boolean
  auth_type: AuthType
  auth_config?: AuthConfig | null
  assertions: Assertion[]
  dns_record_type: DnsRecordType | null
  dns_expected_value: string | null
  ssl_warn_days: number | null
  consecutive_failures: number
  last_checked_at: string | null
  last_response_time_ms: number | null
  ssl_expires_at: string | null
  ssl_days_remaining: number | null
  tags: string[]
  created_at: string
  updated_at: string
}

// -----------------------------------------------------------------------------
// Incident Schemas & Interfaces
// -----------------------------------------------------------------------------

export const IncidentSeverity = z.enum(['down', 'degraded'])
export type IncidentSeverity = z.infer<typeof IncidentSeverity>

export const IncidentStatus = z.enum(['open', 'resolved'])
export type IncidentStatus = z.infer<typeof IncidentStatus>

export const IncidentSource = z.enum(['auto', 'manual'])
export type IncidentSource = z.infer<typeof IncidentSource>

export const IncidentEventType = z.enum(['detected', 'opened', 'note', 'recovered', 'resolved'])
export type IncidentEventType = z.infer<typeof IncidentEventType>

export const createIncidentSchema = z
  .object({
    monitor_id: z.number().int().positive().optional(),
    monitorId: z.number().int().positive().optional(),
    title: z
      .string()
      .trim()
      .min(1, 'Title is required')
      .max(200, 'Title must be at most 200 characters'),
    severity: IncidentSeverity.default('down'),
    message: z.string().trim().min(1).max(2000).optional(),
  })
  .refine((data) => data.monitor_id !== undefined || data.monitorId !== undefined, {
    message: 'monitor_id or monitorId is required',
    path: ['monitorId'],
  })
  .transform((data) => ({
    monitor_id: (data.monitor_id ?? data.monitorId)!,
    title: data.title,
    severity: data.severity,
    ...(data.message !== undefined ? { message: data.message } : {}),
  }))
export type CreateIncidentInput = z.output<typeof createIncidentSchema>

export const addIncidentNoteSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Message is required')
    .max(2000, 'Message must be at most 2000 characters'),
})
export type AddIncidentNoteInput = z.infer<typeof addIncidentNoteSchema>

export const resolveIncidentSchema = z.object({
  message: z.string().trim().min(1).max(2000).optional(),
})
export type ResolveIncidentInput = z.infer<typeof resolveIncidentSchema>

export interface IncidentEventRecord {
  id: number
  incident_id: number
  event_type: 'detected' | 'opened' | 'note' | 'recovered' | 'resolved'
  message: string
  created_at: string
}

export interface IncidentRecord {
  id: number
  monitor_id: number
  monitor_name?: string
  project_id?: number
  project_name?: string
  service_id?: number
  service_name?: string
  title: string
  severity: 'down' | 'degraded'
  status: 'open' | 'resolved'
  source: 'auto' | 'manual'
  started_at: string
  resolved_at: string | null
  duration_seconds: number | null
  created_at: string
  updated_at: string
  events?: IncidentEventRecord[]
}
