import { z } from 'zod'

export const TASK_LABEL_COLORS = [
  'gray',
  'brown',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
  'red',
] as const

export const taskLabelColorSchema = z.enum(TASK_LABEL_COLORS)

export const createTaskLabelSchema = z.object({
  name: z.string().trim().min(1, 'Label name is required').max(50),
  color: taskLabelColorSchema.optional(),
})

export const updateTaskLabelSchema = z
  .object({
    name: z.string().trim().min(1, 'Label name is required').max(50).optional(),
    color: taskLabelColorSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.color !== undefined, {
    message: 'At least one field must be provided',
  })

export type TaskLabelColor = z.infer<typeof taskLabelColorSchema>
export type CreateTaskLabelInput = z.infer<typeof createTaskLabelSchema>
export type UpdateTaskLabelInput = z.infer<typeof updateTaskLabelSchema>

export interface TaskLabelRecord {
  id: number
  name: string
  color: TaskLabelColor
  createdAt: string
}
