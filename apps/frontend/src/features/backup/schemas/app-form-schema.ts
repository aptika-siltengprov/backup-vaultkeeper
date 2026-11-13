import { z } from 'zod'
import { validateCron } from '@/lib/cron-validate'

export const MAX_FILE_SIZE = 500 * 1024

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
])

export const appFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must not exceed 100 characters'),
  url: z.string().trim().min(1, 'URL is required').url('Invalid URL format'),
  description: z.string().max(500, 'Description must not exceed 500 characters'),
  status: z.enum(['active', 'inactive']),
  tags: z.array(z.string().min(1).max(30)),
  defaultStorageTargetId: z.number().int().nullable(),
  backupSchedule: z
    .string()
    .nullable()
    .refine((val) => val === null || val === '' || validateCron(val), {
      message: 'Invalid cron expression',
    }),
  verificationSchedule: z
    .string()
    .nullable()
    .refine((val) => val === null || val === '' || validateCron(val), {
      message: 'Invalid cron expression',
    }),
})

export type AppFormData = z.infer<typeof appFormSchema>
