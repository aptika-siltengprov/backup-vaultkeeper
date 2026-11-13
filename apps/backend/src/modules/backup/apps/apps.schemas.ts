import { z } from 'zod'
import { validate } from '../../../scheduler-cron.js'

const cronRefinement = (val: string | null | undefined, ctx: z.RefinementCtx): void => {
  if (val === null || val === undefined || val === '') return
  if (!validate(val)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Invalid cron expression',
    })
  }
}

export const appValidationSchema = z.object({
  name: z
    .string({ message: 'Name is required' })
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must not exceed 100 characters'),
  url: z.string({ message: 'URL is required' }).trim().url('Invalid URL format'),
  description: z
    .string()
    .max(500, 'Description must not exceed 500 characters')
    .optional()
    .nullable()
    .or(z.literal('')),
  status: z.enum(['active', 'inactive'], {
    message: "Status must be either 'active' or 'inactive'",
  }),
  tags: z
    .array(
      z
        .string()
        .min(1, 'Tag name cannot be empty')
        .max(30, 'Tag name must not exceed 30 characters'),
    )
    .optional(),
  default_storage_target_id: z
    .number()
    .int({ message: 'default_storage_target_id must be an integer' })
    .nullable()
    .optional(),
  backup_schedule: z.string().nullable().optional().superRefine(cronRefinement),
  verification_schedule: z.string().nullable().optional().superRefine(cronRefinement),
})

export type AppValidationInput = z.infer<typeof appValidationSchema>

export interface App {
  id: number
  name: string
  url: string
  description: string | null
  status: 'active' | 'inactive'
  logo_path: string | null
  logo_url?: string | null
  trigger_token?: string | null
  default_storage_target_id: number | null
  default_storage_target?: {
    name: string
    status: 'active' | 'inactive'
  } | null
  backup_schedule: string | null
  verification_schedule: string | null
  tags?: string[]
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface ValidatedAppInput {
  name: string
  url: string
  description: string | null
  status: 'active' | 'inactive'
  tags: string[]
  default_storage_target_id: number | null
  backup_schedule: string | null
  verification_schedule: string | null
}

export type SchedulableApp = Pick<App, 'id' | 'name' | 'backup_schedule' | 'verification_schedule'>
