import { z } from 'zod'
import { calendarDateRegex, isValidCalendarDate } from '../../../utils/validation.js'
import type { MilestoneRecord } from '../milestones/milestones.schemas.js'
import type { TaskWithProjectRecord } from './tasks.schemas.js'

const dateParamSchema = (label: string) =>
  z
    .string({ message: `${label} is required` })
    .trim()
    .regex(calendarDateRegex, `${label} must be in YYYY-MM-DD format`)
    .refine(isValidCalendarDate, `${label} must be a valid calendar date`)

export const calendarQuerySchema = z
  .object({
    from: dateParamSchema('from'),
    to: dateParamSchema('to'),
    projectId: z.preprocess(
      (val) => (val === '' || val === undefined ? undefined : val),
      z.coerce.number().int().positive('Project ID must be a positive integer').optional(),
    ),
    includeDone: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val === 'true'),
  })
  .refine((data) => data.from <= data.to, {
    message: 'from must be on or before to',
    path: ['to'],
  })

export type CalendarQuery = z.infer<typeof calendarQuerySchema>

export interface CalendarMilestoneRecord extends MilestoneRecord {
  project: {
    id: number
    name: string
    key: string
    emoji: string
  }
}

export interface CalendarResponse {
  tasks: TaskWithProjectRecord[]
  milestones: CalendarMilestoneRecord[]
}
