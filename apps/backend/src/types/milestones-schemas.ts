import { z } from 'zod'

const dateRegex = /^\d{4}-\d{2}-\d{2}$/

export const createMilestoneSchema = z.object({
  name: z.string().trim().min(1, 'Milestone name is required').max(100),
  targetDate: z
    .string()
    .trim()
    .regex(dateRegex, 'Target date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
})

export const updateMilestoneSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  targetDate: z
    .string()
    .trim()
    .regex(dateRegex, 'Target date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  state: z.enum(['open', 'closed']).optional(),
  force: z.boolean().optional(),
})

export type CreateMilestoneInput = z.infer<typeof createMilestoneSchema>
export type UpdateMilestoneInput = z.infer<typeof updateMilestoneSchema>

export interface MilestoneRecord {
  id: number
  projectId: number
  name: string
  targetDate: string | null
  state: 'open' | 'closed'
  createdAt: string
  updatedAt: string
}

export interface MilestoneWithCounts extends MilestoneRecord {
  totalTaskCount: number
  unfinishedTaskCount: number
}
