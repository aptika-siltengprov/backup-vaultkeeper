import { z } from 'zod'

export const MAX_COMMENT_MARKDOWN_LENGTH = 50_000

const bodyMarkdownSchema = z
  .string()
  .trim()
  .min(1, 'Comment cannot be empty')
  .max(
    MAX_COMMENT_MARKDOWN_LENGTH,
    `Comment must be at most ${MAX_COMMENT_MARKDOWN_LENGTH} characters`,
  )

export const createTaskCommentSchema = z.object({
  bodyMarkdown: bodyMarkdownSchema,
})

export const updateTaskCommentSchema = z.object({
  bodyMarkdown: bodyMarkdownSchema,
})

export type CreateTaskCommentInput = z.infer<typeof createTaskCommentSchema>
export type UpdateTaskCommentInput = z.infer<typeof updateTaskCommentSchema>

export interface TaskCommentRecord {
  id: number
  taskId: number
  authorUserId: string | null
  authorName: string
  agentKeyId: number | null
  agentKeyLabel: string | null
  bodyMarkdown: string
  createdAt: string
  updatedAt: string
}
