import { z } from 'zod'
import type { MonitorState } from './monitors.schemas.js'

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
  key: string
  description: string | null
  logo_url: string | null
  tags: string[]
  health_state: MonitorState
  services?: ServiceRecord[]
  services_count?: number
  monitors_count?: number
  created_at: string
  updated_at: string
}
