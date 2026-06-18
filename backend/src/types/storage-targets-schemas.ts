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
    s3_endpoint: z.string().trim().optional().nullable(),
    s3_region: z.string().trim().optional().nullable(),
    s3_bucket: z.string().trim().optional().nullable(),
    s3_access_key: z.string().trim().optional().nullable(),
    s3_secret_key: z.string().trim().optional().nullable(),
    s3_path: z.string().trim().optional().nullable(),
    sftp_host: z.string().trim().optional().nullable(),
    sftp_port: z.number().int().min(1).max(65535).optional().nullable(),
    sftp_username: z.string().trim().optional().nullable(),
    sftp_private_key: z.string().trim().optional().nullable(),
    sftp_path: z.string().trim().optional().nullable(),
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
    } else if (data.type === 's3') {
      if (!data.s3_endpoint || data.s3_endpoint.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 's3_endpoint is required for s3 type',
          path: ['s3_endpoint'],
        })
      } else {
        try {
          new URL(data.s3_endpoint)
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 's3_endpoint must be a valid URL',
            path: ['s3_endpoint'],
          })
        }
      }

      if (!data.s3_bucket || data.s3_bucket.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 's3_bucket is required for s3 type',
          path: ['s3_bucket'],
        })
      }

      if (!data.s3_access_key || data.s3_access_key.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 's3_access_key is required for s3 type',
          path: ['s3_access_key'],
        })
      }

      if (!data.s3_secret_key || data.s3_secret_key.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 's3_secret_key is required for s3 type',
          path: ['s3_secret_key'],
        })
      }
    } else if (data.type === 'sftp') {
      if (!data.sftp_host || data.sftp_host.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'sftp_host is required for sftp type',
          path: ['sftp_host'],
        })
      }

      if (!data.sftp_username || data.sftp_username.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'sftp_username is required for sftp type',
          path: ['sftp_username'],
        })
      }

      if (!data.sftp_private_key || data.sftp_private_key.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'sftp_private_key is required for sftp type',
          path: ['sftp_private_key'],
        })
      }

      if (!data.sftp_path || data.sftp_path.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'sftp_path is required for sftp type',
          path: ['sftp_path'],
        })
      }
    }
  })

export const storageTargetUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must not exceed 100 characters')
    .optional(),
  type: z
    .enum(['local', 's3', 'sftp'], {
      message: "Type must be 'local', 's3', or 'sftp'",
    })
    .optional(),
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
    .optional(),
  local_path: z.string().trim().optional().nullable(),
  s3_endpoint: z.string().trim().optional().nullable(),
  s3_region: z.string().trim().optional().nullable(),
  s3_bucket: z.string().trim().optional().nullable(),
  s3_access_key: z.string().trim().optional().nullable(),
  s3_secret_key: z.string().trim().optional().nullable(),
  s3_path: z.string().trim().optional().nullable(),
  sftp_host: z.string().trim().optional().nullable(),
  sftp_port: z.number().int().min(1).max(65535).optional().nullable(),
  sftp_username: z.string().trim().optional().nullable(),
  sftp_private_key: z.string().trim().optional().nullable(),
  sftp_path: z.string().trim().optional().nullable(),
})

export type StorageTargetValidationInput = z.infer<typeof storageTargetValidationSchema>
export type StorageTargetUpdateInput = z.infer<typeof storageTargetUpdateSchema>
