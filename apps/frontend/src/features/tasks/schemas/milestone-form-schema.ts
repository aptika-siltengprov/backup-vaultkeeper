import { z } from 'zod'

export const milestoneFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Milestone name is required')
    .max(100, 'Milestone name must not exceed 100 characters'),
  targetDate: z
    .string()
    .refine(
      (val) => val.trim() === '' || /^\d{4}-\d{2}-\d{2}$/.test(val.trim()),
      'Target date must be a valid YYYY-MM-DD date',
    ),
})

export type MilestoneFormData = z.infer<typeof milestoneFormSchema>
