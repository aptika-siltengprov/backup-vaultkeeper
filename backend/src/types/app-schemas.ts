import { z } from 'zod'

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
  backup_schedule: z.string().nullable().optional(),
  verification_schedule: z.string().nullable().optional(),
})

export type AppValidationInput = z.infer<typeof appValidationSchema>
