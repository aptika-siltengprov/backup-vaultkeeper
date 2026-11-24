import { z } from 'zod'

export function createStorageTargetFormSchema(mode: 'create' | 'edit') {
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(1, 'Name is required')
        .max(100, 'Name must not exceed 100 characters'),
      description: z.string().max(500, 'Description must not exceed 500 characters'),
      status: z.enum(['active', 'inactive']),
      type: z.enum(['local', 's3', 'sftp']),
      localPath: z.string().trim(),
      s3Endpoint: z.string().trim(),
      s3PublicEndpoint: z.string().trim(),
      s3Region: z.string().trim(),
      s3Bucket: z.string().trim(),
      s3AccessKey: z.string().trim(),
      s3SecretKey: z.string().trim(),
      s3Path: z.string().trim(),
      sftpHost: z.string().trim(),
      sftpPort: z.union([z.number(), z.string()]),
      sftpUsername: z.string().trim(),
      sftpPrivateKey: z.string().trim(),
      sftpPassword: z.string().trim(),
      sftpPath: z.string().trim(),
    })
    .superRefine((data, ctx) => {
      if (data.type === 'local') {
        if (!data.localPath || data.localPath.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Path is required',
            path: ['localPath'],
          })
        } else if (!data.localPath.startsWith('/')) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Path must be an absolute path starting with /',
            path: ['localPath'],
          })
        }
      } else if (data.type === 's3') {
        if (!data.s3Endpoint || data.s3Endpoint.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Endpoint is required',
            path: ['s3Endpoint'],
          })
        } else {
          try {
            const url = new URL(data.s3Endpoint)
            if (!['http:', 'https:'].includes(url.protocol)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Endpoint must use http or https protocol',
                path: ['s3Endpoint'],
              })
            }
          } catch {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Endpoint must be a valid URL',
              path: ['s3Endpoint'],
            })
          }
        }

        if (data.s3PublicEndpoint && data.s3PublicEndpoint.trim() !== '') {
          try {
            const url = new URL(data.s3PublicEndpoint)
            if (!['http:', 'https:'].includes(url.protocol)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Public Endpoint must use http or https protocol',
                path: ['s3PublicEndpoint'],
              })
            }
          } catch {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Public Endpoint must be a valid URL',
              path: ['s3PublicEndpoint'],
            })
          }
        }

        if (!data.s3Bucket || data.s3Bucket.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Bucket is required',
            path: ['s3Bucket'],
          })
        }

        if (mode === 'create') {
          if (!data.s3AccessKey || data.s3AccessKey.trim() === '') {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Access Key is required',
              path: ['s3AccessKey'],
            })
          }

          if (!data.s3SecretKey || data.s3SecretKey.trim() === '') {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Secret Key is required',
              path: ['s3SecretKey'],
            })
          }
        }
      } else if (data.type === 'sftp') {
        if (!data.sftpHost || data.sftpHost.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Host is required',
            path: ['sftpHost'],
          })
        }

        if (data.sftpPort === undefined || data.sftpPort === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Port is required',
            path: ['sftpPort'],
          })
        } else {
          const num = Number(data.sftpPort)
          if (isNaN(num) || num < 1 || num > 65535 || !Number.isInteger(num)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Port must be a valid integer between 1 and 65535',
              path: ['sftpPort'],
            })
          }
        }

        if (!data.sftpUsername || data.sftpUsername.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Username is required',
            path: ['sftpUsername'],
          })
        }

        if (mode === 'create') {
          const hasPrivateKey = data.sftpPrivateKey && data.sftpPrivateKey.trim() !== ''
          const hasPassword = data.sftpPassword && data.sftpPassword.trim() !== ''
          if (!hasPrivateKey && !hasPassword) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'At least one of password or private key is required',
              path: ['sftpPrivateKey'],
            })
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'At least one of password or private key is required',
              path: ['sftpPassword'],
            })
          }
        }

        if (!data.sftpPath || data.sftpPath.trim() === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Path is required',
            path: ['sftpPath'],
          })
        }
      }
    })
}
