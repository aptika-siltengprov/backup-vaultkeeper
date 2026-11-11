import { z } from 'zod'

export const createAppKeySchema = z.object({
  label: z
    .string({ message: 'Label is required' })
    .trim()
    .min(1, 'Label must not be empty')
    .max(50, 'Label must not exceed 50 characters'),
})

export type CreateAppKeyInput = z.infer<typeof createAppKeySchema>
