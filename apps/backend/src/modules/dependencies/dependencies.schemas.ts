import { z } from 'zod'

export function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

export const dependencySourceTypeSchema = z.enum(['local', 'git'])
export const dependencyEcosystemSchema = z.enum(['node', 'go', 'php'])
export const dependencyScheduleSchema = z.enum(['manual', 'daily', 'weekly'])
export const dependencyUpdateTypeSchema = z.enum(['none', 'patch', 'minor', 'major'])
export const dependencySeveritySchema = z.enum(['critical', 'high', 'medium', 'low', 'unknown'])
export const dependencyScanStatusSchema = z.enum(['running', 'success', 'failed'])
export const dependencyTriggerTypeSchema = z.enum(['manual', 'scheduled'])
export const dependencyLockfileTypeSchema = z.enum([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'go.sum',
  'composer.lock',
])

export type DependencySourceType = z.infer<typeof dependencySourceTypeSchema>
export type DependencyEcosystem = z.infer<typeof dependencyEcosystemSchema>
export type DependencySchedule = z.infer<typeof dependencyScheduleSchema>
export type DependencyUpdateType = z.infer<typeof dependencyUpdateTypeSchema>
export type DependencySeverity = z.infer<typeof dependencySeveritySchema>
export type DependencyScanStatus = z.infer<typeof dependencyScanStatusSchema>
export type DependencyTriggerType = z.infer<typeof dependencyTriggerTypeSchema>
export type DependencyLockfileType = z.infer<typeof dependencyLockfileTypeSchema>

const optionalNoControlText = (maxLen: number, message: string, controlMessage: string) =>
  z
    .string()
    .refine((val) => !hasControlChars(val), controlMessage)
    .transform((val) => val.trim())
    .pipe(
      z
        .string()
        .max(maxLen, message)
        .transform((val) => (val === '' ? null : val)),
    )
    .nullable()
    .optional()

const optionalLocalPathSchema = z
  .string()
  .refine((val) => !val.includes('\0'), 'Local path must not contain NUL bytes')
  .transform((val) => val.trim())
  .pipe(
    z
      .string()
      .max(1000, 'Local path must be 1000 characters or fewer')
      .transform((val) => (val === '' ? null : val)),
  )
  .nullable()
  .optional()

const optionalRepoUrlSchema = optionalNoControlText(
  2000,
  'Repository URL must be 2000 characters or fewer',
  'Repository URL must not contain control characters',
)

const optionalBranchSchema = optionalNoControlText(
  255,
  'Branch must be 255 characters or fewer',
  'Branch must not contain control characters',
)

const optionalSubpathSchema = optionalNoControlText(
  500,
  'Subpath must be 500 characters or fewer',
  'Subpath must not contain control characters',
)

export const createDependencyTargetSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Name is required')
      .max(120, 'Name must be 120 characters or fewer'),
    source_type: dependencySourceTypeSchema.default('local'),
    ecosystem: dependencyEcosystemSchema.default('node'),
    local_path: optionalLocalPathSchema,
    repo_url: optionalRepoUrlSchema,
    branch: optionalBranchSchema,
    git_credential_id: z.number().int().positive().nullable().optional(),
    subpath: optionalSubpathSchema,
    schedule: dependencyScheduleSchema.default('daily'),
  })
  .superRefine((data, ctx) => {
    if (data.source_type === 'local' && !data.local_path) {
      ctx.addIssue({
        code: 'custom',
        path: ['local_path'],
        message: 'Local path is required for local dependency targets',
      })
    }
    if (data.source_type === 'git' && !data.repo_url) {
      ctx.addIssue({
        code: 'custom',
        path: ['repo_url'],
        message: 'Repository URL is required for git dependency targets',
      })
    }
  })

export const updateDependencyTargetSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Name is required')
      .max(120, 'Name must be 120 characters or fewer')
      .optional(),
    source_type: dependencySourceTypeSchema.optional(),
    ecosystem: dependencyEcosystemSchema.optional(),
    local_path: optionalLocalPathSchema,
    repo_url: optionalRepoUrlSchema,
    branch: optionalBranchSchema,
    git_credential_id: z.number().int().positive().nullable().optional(),
    subpath: optionalSubpathSchema,
    schedule: dependencyScheduleSchema.optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  })

export type CreateDependencyTargetInput = z.infer<typeof createDependencyTargetSchema>
export type UpdateDependencyTargetInput = z.infer<typeof updateDependencyTargetSchema>

export interface DependencyScanSummary {
  id: number
  status: DependencyScanStatus
  trigger_type: DependencyTriggerType
  commit_sha: string | null
  lockfile_type: DependencyLockfileType | null
  total_packages: number
  direct_packages: number
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
  vuln_unknown: number
  error_message: string | null
  started_at: string
  finished_at: string | null
}

export interface DependencyTargetRecord {
  id: number
  project_id: number
  name: string
  source_type: DependencySourceType
  ecosystem: DependencyEcosystem
  repo_url: string | null
  branch: string | null
  git_credential_id: number | null
  local_path: string | null
  subpath: string | null
  schedule: DependencySchedule
  last_scan_at: string | null
  last_scan_status: DependencyScanStatus | null
  created_at: string
  updated_at: string
  latest_scan: DependencyScanSummary | null
  latest_success_scan: DependencyScanSummary | null
}

export interface DependencyScanRecord extends DependencyScanSummary {
  target_id: number
  commit_sha: string | null
}

export interface DependencyPackageRecord {
  id: number
  target_id: number
  name: string
  current_version: string
  latest_version: string | null
  update_type: DependencyUpdateType
  is_direct: boolean
  is_dev: boolean
  ecosystem: DependencyEcosystem
}

export interface DependencyVulnerabilityRecord {
  id: number
  target_id: number
  package_name: string
  installed_version: string
  advisory_id: string
  aliases: string[]
  severity: DependencySeverity
  fixed_version: string | null
  summary: string | null
  reference_url: string | null
}

export interface DependencySnapshotResponse {
  target: DependencyTargetRecord
  latest_scan: DependencyScanRecord | null
  latest_success_scan: DependencyScanRecord | null
  packages: DependencyPackageRecord[]
  vulnerabilities: DependencyVulnerabilityRecord[]
  scans: DependencyScanRecord[]
}

export const globalDependencySeverityFilterSchema = z.enum([
  'any',
  'none',
  'critical',
  'high',
  'medium',
  'low',
  'unknown',
])

export const globalDependenciesQuerySchema = z.object({
  ecosystem: dependencyEcosystemSchema.optional(),
  projectId: z.coerce.number().int().positive().optional(),
  severity: globalDependencySeverityFilterSchema.optional(),
  search: z.string().trim().max(200).optional(),
})

export type GlobalDependencySeverityFilter = z.infer<typeof globalDependencySeverityFilterSchema>
export type GlobalDependenciesQuery = z.infer<typeof globalDependenciesQuerySchema>

export interface DependenciesProjectSummary {
  configured: boolean
  target_count: number
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
  vuln_unknown: number
  last_scan_status: DependencyScanStatus | null
  last_scan_at: string | null
}

export interface GlobalDependencyTargetRecord extends DependencyTargetRecord {
  project_name: string
  project_key: string
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
  vuln_unknown: number
}

export interface GlobalDependenciesTotals {
  target_count: number
  project_count: number
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
  vuln_unknown: number
}

export interface GlobalDependenciesOverviewResponse {
  targets: GlobalDependencyTargetRecord[]
  totals: GlobalDependenciesTotals
  projects: Array<{ id: number; name: string; key: string }>
}
