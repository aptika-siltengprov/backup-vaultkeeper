import { z } from 'zod'

export const projectKeyRegex = /^[A-Z][A-Z0-9]{1,5}$/

export const projectFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Project name is required')
    .max(100, 'Project name must not exceed 100 characters'),
  key: z
    .string()
    .regex(
      projectKeyRegex,
      'Project key must be 2–6 uppercase alphanumeric characters starting with a letter',
    ),
  emoji: z.string().trim().min(1, 'Emoji is required').max(32),
})

export type ProjectFormData = z.infer<typeof projectFormSchema>
