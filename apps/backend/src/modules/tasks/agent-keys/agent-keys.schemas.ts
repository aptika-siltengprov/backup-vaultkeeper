import { z } from 'zod'
import { config } from '../../../config/index.js'

export const AGENT_KEY_PREFIX = 'mw_ag_'

export const createAgentKeySchema = z
  .object({
    label: z.string().trim().min(1, 'Label is required').max(100),
    expiresInSeconds: z.number().int().positive().optional(),
    expiresAt: z.string().datetime({ offset: true }).optional(),
    projectIds: z.array(z.number().int().positive()).max(100).optional(),
    rateLimitMax: z.number().int().min(1).max(10000).nullable().optional(),
    rateLimitWindowSeconds: z.number().int().min(10).max(86400).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.expiresInSeconds === undefined && data.expiresAt === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresInSeconds'],
        message: 'Either expiresInSeconds or expiresAt is required',
      })
    }
    if (data.expiresInSeconds !== undefined && data.expiresAt !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresAt'],
        message: 'Provide either expiresInSeconds or expiresAt, not both',
      })
    }

    const maxTtlMs = config.agentKeyMaxTtlDays * 24 * 60 * 60 * 1000
    if (data.expiresInSeconds !== undefined && data.expiresInSeconds * 1000 > maxTtlMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresInSeconds'],
        message: `Expiration cannot exceed ${config.agentKeyMaxTtlDays} days`,
      })
    }
    if (data.expiresAt !== undefined) {
      const targetMs = new Date(data.expiresAt).getTime()
      const nowMs = Date.now()
      if (targetMs <= nowMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expiresAt'],
          message: 'Expiration must be in the future',
        })
      } else if (targetMs - nowMs > maxTtlMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expiresAt'],
          message: `Expiration cannot exceed ${config.agentKeyMaxTtlDays} days`,
        })
      }
    }

    if (
      data.rateLimitWindowSeconds !== undefined &&
      data.rateLimitWindowSeconds !== null &&
      (data.rateLimitMax === undefined || data.rateLimitMax === null)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rateLimitMax'],
        message: 'rateLimitMax is required when rateLimitWindowSeconds is set',
      })
    }
  })

export type CreateAgentKeyInput = z.infer<typeof createAgentKeySchema>

export interface AgentKeyMetadataResponse {
  id: number
  label: string
  key_prefix: string
  project_ids: number[] | null
  rate_limit_max: number | null
  rate_limit_window_seconds: number | null
  expires_at: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

export interface CreateAgentKeyResponse extends AgentKeyMetadataResponse {
  key: string
}
