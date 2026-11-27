import { z } from 'zod'
import { normalizeS3Path } from '../storage-drivers/s3-driver.js'

function validateHttpUrl(
  value: string,
  field: 's3_endpoint' | 's3_public_endpoint',
  ctx: z.RefinementCtx,
): void {
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${field} must use http or https protocol`,
        path: [field],
      })
    }
  } catch {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `${field} must be a valid URL`,
      path: [field],
    })
  }
}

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
    s3_public_endpoint: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => (val === '' ? null : val)),
    s3_region: z.string().trim().optional().nullable(),
    s3_bucket: z.string().trim().optional().nullable(),
    s3_access_key: z.string().trim().optional().nullable(),
    s3_secret_key: z.string().trim().optional().nullable(),
    s3_path: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => (val === undefined ? undefined : normalizeS3Path(val))),
    sftp_host: z.string().trim().optional().nullable(),
    sftp_port: z.number().int().min(1).max(65535).optional().nullable(),
    sftp_username: z.string().trim().optional().nullable(),
    sftp_private_key: z.string().trim().optional().nullable(),
    sftp_password: z.string().trim().optional().nullable(),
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
      if (data.local_path && !data.local_path.startsWith('/')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'local_path must be an absolute path starting with /',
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
        validateHttpUrl(data.s3_endpoint, 's3_endpoint', ctx)
      }

      if (
        data.s3_public_endpoint !== undefined &&
        data.s3_public_endpoint !== null &&
        data.s3_public_endpoint.trim() !== ''
      ) {
        validateHttpUrl(data.s3_public_endpoint, 's3_public_endpoint', ctx)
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

      const hasPrivateKey = data.sftp_private_key && data.sftp_private_key.trim() !== ''
      const hasPassword = data.sftp_password && data.sftp_password.trim() !== ''
      if (!hasPrivateKey && !hasPassword) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'At least one of sftp_private_key or sftp_password is required',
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

export const storageTargetUpdateSchema = z
  .object({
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
    s3_public_endpoint: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => (val === '' ? null : val)),
    s3_region: z.string().trim().optional().nullable(),
    s3_bucket: z.string().trim().optional().nullable(),
    s3_access_key: z.string().trim().optional().nullable(),
    s3_secret_key: z.string().trim().optional().nullable(),
    s3_path: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => (val === undefined ? undefined : normalizeS3Path(val))),
    sftp_host: z.string().trim().optional().nullable(),
    sftp_port: z.number().int().min(1).max(65535).optional().nullable(),
    sftp_username: z.string().trim().optional().nullable(),
    sftp_private_key: z.string().trim().optional().nullable(),
    sftp_password: z.string().trim().optional().nullable(),
    sftp_path: z.string().trim().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (
      data.s3_endpoint !== undefined &&
      data.s3_endpoint !== null &&
      data.s3_endpoint.trim() !== ''
    ) {
      validateHttpUrl(data.s3_endpoint, 's3_endpoint', ctx)
    }

    if (
      data.s3_public_endpoint !== undefined &&
      data.s3_public_endpoint !== null &&
      data.s3_public_endpoint.trim() !== ''
    ) {
      validateHttpUrl(data.s3_public_endpoint, 's3_public_endpoint', ctx)
    }

    if (
      data.local_path !== undefined &&
      data.local_path !== null &&
      data.local_path.trim() !== ''
    ) {
      if (!data.local_path.startsWith('/')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'local_path must be an absolute path starting with /',
          path: ['local_path'],
        })
      }
    }

    if (data.sftp_path !== undefined && data.sftp_path !== null && data.sftp_path.trim() === '') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'sftp_path must not be empty',
        path: ['sftp_path'],
      })
    }
  })

export type StorageTargetValidationInput = z.infer<typeof storageTargetValidationSchema>
export type StorageTargetUpdateInput = z.infer<typeof storageTargetUpdateSchema>

export interface StorageTargetResponse {
  id: number
  name: string
  type: 's3' | 'local' | 'sftp'
  status: 'active' | 'inactive'
  description: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null

  // S3 fields
  s3_endpoint: string | null
  s3_public_endpoint: string | null
  s3_region: string | null
  s3_bucket: string | null
  s3_access_key?: string | null
  s3_secret_key?: string | null
  s3_path: string | null

  // Local fields
  local_path: string | null

  // SFTP fields
  sftp_host: string | null
  sftp_port: number | null
  sftp_username: string | null
  sftp_private_key?: string | null
  sftp_password?: string | null
  sftp_path: string | null
}
