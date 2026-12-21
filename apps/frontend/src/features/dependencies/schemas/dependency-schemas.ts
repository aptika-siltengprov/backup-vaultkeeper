import { z } from 'zod'

export const dependencyTargetFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(120, 'Name must be 120 characters or fewer'),
  ecosystem: z.enum(['node', 'go', 'php']),
  localPath: z
    .string()
    .trim()
    .min(1, 'Local path is required')
    .max(1000, 'Local path must be 1000 characters or fewer'),
  subpath: z.string().trim().max(500, 'Subpath must be 500 characters or fewer'),
})

export type DependencyTargetFormValues = z.infer<typeof dependencyTargetFormSchema>
