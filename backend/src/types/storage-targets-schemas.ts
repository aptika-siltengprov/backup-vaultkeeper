import { z } from 'zod'

export const storageTargetValidationSchema = z
  .object({
    name: z
      .string({ message: 'Name is required' })
      .trim()
      .min(1, 'Name is required')
      .max(100, 'Name must not exceed 100 characters'),
    type: z.enum(['local', 's3', 'sftp'], {
      message: "Type must be 'local', 's3', or 'sftp'",
    }),
    description: z
      .string()
      .max(500, 'Description must not exceed 500 characters')
      .optional()
      .nullable()
      .or(z.literal('')),
    status: z
      .enum(['active', 'inactive'], {
        message: "Status must be either 'active' or 'inactive'",
      })
      .optional()
      .default('active'),
    local_path: z.string().trim().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'local') {
      if (!data.local_path || data.local_path.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'local_path is required for local type',
          path: ['local_path'],
        })
      }
    } else {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Type '${data.type}' is not yet supported`,
        path: ['type'],
      })
    }
  })

export type StorageTargetValidationInput = z.infer<typeof storageTargetValidationSchema>
