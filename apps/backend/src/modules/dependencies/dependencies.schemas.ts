import { z } from 'zod'

export const dependencySourceTypeSchema = z.enum(['local'])
export const dependencyEcosystemSchema = z.enum(['node'])
export const dependencyScheduleSchema = z.enum(['manual', 'daily', 'weekly'])
export const dependencyUpdateTypeSchema = z.enum(['none', 'patch', 'minor', 'major'])
export const dependencySeveritySchema = z.enum(['critical', 'high', 'medium', 'low', 'unknown'])
export const dependencyScanStatusSchema = z.enum(['running', 'success', 'failed'])
export const dependencyTriggerTypeSchema = z.enum(['manual', 'scheduled'])
export const nodeLockfileTypeSchema = z.enum(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'])

export type DependencySourceType = z.infer<typeof dependencySourceTypeSchema>
export type DependencyEcosystem = z.infer<typeof dependencyEcosystemSchema>
export type DependencySchedule = z.infer<typeof dependencyScheduleSchema>
export type DependencyUpdateType = z.infer<typeof dependencyUpdateTypeSchema>
export type DependencySeverity = z.infer<typeof dependencySeveritySchema>
export type DependencyScanStatus = z.infer<typeof dependencyScanStatusSchema>
export type DependencyTriggerType = z.infer<typeof dependencyTriggerTypeSchema>
export type NodeLockfileType = z.infer<typeof nodeLockfileTypeSchema>

const optionalSubpathSchema = z
  .string()
  .trim()
  .max(500, 'Subpath must be 500 characters or fewer')
  .transform((val) => (val === '' ? null : val))
  .nullable()
  .optional()

export const createDependencyTargetSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(120, 'Name must be 120 characters or fewer'),
  source_type: dependencySourceTypeSchema.default('local'),
  ecosystem: dependencyEcosystemSchema.default('node'),
  local_path: z
    .string()
    .trim()
    .min(1, 'Local path is required')
    .max(1000, 'Local path must be 1000 characters or fewer'),
  subpath: optionalSubpathSchema,
  schedule: dependencyScheduleSchema.default('manual'),
})

export const updateDependencyTargetSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Name is required')
      .max(120, 'Name must be 120 characters or fewer')
      .optional(),
    local_path: z
      .string()
      .trim()
      .min(1, 'Local path is required')
      .max(1000, 'Local path must be 1000 characters or fewer')
      .optional(),
    subpath: optionalSubpathSchema,
    schedule: dependencyScheduleSchema.optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  })

export const snapshotFilterQuerySchema = z.object({
  search: z.string().trim().optional(),
  severity: dependencySeveritySchema.optional(),
  update_type: z.enum(['outdated', 'major', 'minor', 'patch', 'none']).optional(),
  is_dev: z.enum(['true', 'false']).optional(),
})

export type CreateDependencyTargetInput = z.infer<typeof createDependencyTargetSchema>
export type UpdateDependencyTargetInput = z.infer<typeof updateDependencyTargetSchema>
export type SnapshotFilterQuery = z.infer<typeof snapshotFilterQuerySchema>

export interface DependencyScanSummary {
  id: number
  status: DependencyScanStatus
  trigger_type: DependencyTriggerType
  lockfile_type: NodeLockfileType | null
  total_packages: number
  direct_packages: number
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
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
  packages: DependencyPackageRecord[]
  vulnerabilities: DependencyVulnerabilityRecord[]
  scans: DependencyScanRecord[]
}
