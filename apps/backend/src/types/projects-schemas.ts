import { z } from 'zod'

export const projectKeySchema = z
  .string()
  .regex(
    /^[A-Z][A-Z0-9]{1,5}$/,
    'Project key must be 2-6 uppercase alphanumeric characters starting with a letter',
  )

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(100),
  key: projectKeySchema,
  emoji: z.string().trim().min(1).max(10).optional(),
  overviewMarkdown: z.string().optional(),
})

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    emoji: z.string().trim().min(1).max(10).optional(),
    overviewMarkdown: z.string().optional(),
    archived: z.boolean().optional(),
    key: z.unknown().optional(),
  })
  .refine((data) => data.key === undefined, {
    message: 'Project key is immutable and cannot be updated',
    path: ['key'],
  })

export type CreateProjectInput = z.infer<typeof createProjectSchema>
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>

export interface ProjectRecord {
  id: number
  name: string
  key: string
  emoji: string
  overviewMarkdown: string
  taskSeq: number
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ProjectDetails extends ProjectRecord {
  activeTaskCount: number
  archivedTaskCount: number
}
