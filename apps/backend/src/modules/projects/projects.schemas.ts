import { z } from 'zod'
import { validateFiveFieldCron } from '../../utils/cron.js'

export const projectKeySchema = z
  .string()
  .regex(
    /^[A-Z][A-Z0-9]{1,5}$/,
    'Project key must be 2-6 uppercase alphanumeric characters starting with a letter',
  )

const nullableTrimmedString = z
  .string()
  .trim()
  .transform((val) => (val === '' ? null : val))
  .nullable()
  .optional()

const nullableBackupUrl = z
  .string()
  .trim()
  .transform((val) => {
    if (val === '') return null
    return val.replace(/\/+$/, '')
  })
  .refine((val) => val === null || !/\/api\/backup\/trigger$/i.test(val), {
    message: 'Enter the base URL only — /api/backup/trigger is appended automatically',
  })
  .nullable()
  .optional()

const nullableCronSchedule = z
  .string()
  .trim()
  .transform((val) => (val === '' ? null : val))
  .refine((val) => val === null || validateFiveFieldCron(val), {
    message: 'Must be a valid 5-field UTC cron expression',
  })
  .nullable()
  .optional()

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(100),
  key: projectKeySchema,
  emoji: z.string().trim().min(1).max(32).optional(),
  description: nullableTrimmedString,
  overviewMarkdown: z.string().optional(),
  tags: z.array(z.string().trim().min(1).max(50)).optional(),
  url: nullableBackupUrl,
  defaultStorageTargetId: z.number().int().positive().nullable().optional(),
  backupSchedule: nullableCronSchedule,
  expectedBackupIntervalHours: z.number().positive().nullable().optional(),
  verificationSchedule: nullableCronSchedule,
})

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    emoji: z.string().trim().min(1).max(32).optional(),
    description: nullableTrimmedString,
    overviewMarkdown: z.string().optional(),
    tags: z.array(z.string().trim().min(1).max(50)).optional(),
    archived: z.boolean().optional(),
    clearLogo: z.boolean().optional(),
    url: nullableBackupUrl,
    defaultStorageTargetId: z.number().int().positive().nullable().optional(),
    backupSchedule: nullableCronSchedule,
    expectedBackupIntervalHours: z.number().positive().nullable().optional(),
    verificationSchedule: nullableCronSchedule,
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
  description: string | null
  overviewMarkdown: string
  logoPath: string | null
  url: string | null
  hasTriggerToken: boolean
  defaultStorageTargetId: number | null
  backupSchedule: string | null
  expectedBackupIntervalHours: number | null
  verificationSchedule: string | null
  tags: string[]
  taskSeq: number
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ProjectDetails extends ProjectRecord {
  activeTaskCount: number
  archivedTaskCount: number
}
