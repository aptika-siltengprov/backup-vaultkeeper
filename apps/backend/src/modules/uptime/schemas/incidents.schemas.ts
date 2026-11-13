import { z } from 'zod'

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
