import { z } from 'zod'

export const dependencyTargetFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Name is required')
      .max(120, 'Name must be 120 characters or fewer'),
    sourceType: z.enum(['local', 'git']),
    ecosystem: z.enum(['node', 'go', 'php']),
    schedule: z.enum(['daily', 'weekly', 'manual']),
    repoUrl: z.string().trim().max(2000, 'Repository URL must be 2000 characters or fewer'),
    branch: z.string().trim().max(255, 'Branch must be 255 characters or fewer'),
    gitCredentialId: z.string(),
    localPath: z.string().trim().max(1000, 'Local path must be 1000 characters or fewer'),
    subpath: z.string().trim().max(500, 'Subpath must be 500 characters or fewer'),
  })
  .superRefine((data, ctx) => {
    if (data.sourceType === 'local' && !data.localPath) {
      ctx.addIssue({
        code: 'custom',
        path: ['localPath'],
        message: 'Local path is required',
      })
    }
    if (data.sourceType === 'git') {
      if (!data.repoUrl) {
        ctx.addIssue({
          code: 'custom',
          path: ['repoUrl'],
          message: 'Repository URL is required',
        })
      } else {
        try {
          const parsed = new URL(data.repoUrl)
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            ctx.addIssue({
              code: 'custom',
              path: ['repoUrl'],
              message: 'Repository URL must use http or https protocol',
            })
          } else if (parsed.username || parsed.password) {
            ctx.addIssue({
              code: 'custom',
              path: ['repoUrl'],
              message: 'Do not embed credentials in URL; select a Git Credential instead',
            })
          }
        } catch {
          ctx.addIssue({
            code: 'custom',
            path: ['repoUrl'],
            message: 'Repository URL must be a valid HTTP or HTTPS URL',
          })
        }
      }
    }
  })

export type DependencyTargetFormValues = z.infer<typeof dependencyTargetFormSchema>
