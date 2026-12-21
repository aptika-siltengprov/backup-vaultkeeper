import { z } from 'zod'

export const createGitCredentialFormSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Label is required')
    .max(120, 'Label must be 120 characters or fewer'),
  username: z.string().trim().max(120, 'Username must be 120 characters or fewer'),
  token: z
    .string()
    .trim()
    .min(1, 'Token is required')
    .max(1000, 'Token must be 1000 characters or fewer'),
})

export const updateGitCredentialFormSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Label is required')
    .max(120, 'Label must be 120 characters or fewer'),
  username: z.string().trim().max(120, 'Username must be 120 characters or fewer'),
  token: z.string().trim().max(1000, 'Token must be 1000 characters or fewer'),
})

export type CreateGitCredentialFormValues = z.infer<typeof createGitCredentialFormSchema>
export type UpdateGitCredentialFormValues = z.infer<typeof updateGitCredentialFormSchema>
