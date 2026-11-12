import { z } from 'zod'

const dateRegex = /^\d{4}-\d{2}-\d{2}$/

function isValidCalendarDate(val: string): boolean {
  if (!dateRegex.test(val)) return false
  const [year, month, day] = val.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  )
}

const targetDateSchema = z
  .string()
  .trim()
  .regex(dateRegex, 'Target date must be in YYYY-MM-DD format')
  .refine(isValidCalendarDate, 'Target date must be a valid calendar date')
  .nullable()
  .optional()

export const createMilestoneSchema = z.object({
  name: z.string().trim().min(1, 'Milestone name is required').max(100),
  targetDate: targetDateSchema,
})

export const updateMilestoneSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  targetDate: targetDateSchema,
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
