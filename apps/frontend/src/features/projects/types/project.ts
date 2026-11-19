export interface Project {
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
  verificationSchedule: string | null
  tags: string[]
  taskSeq: number
  expectedBackupIntervalHours?: number | null
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ProjectDetails extends Project {
  activeTaskCount: number
  archivedTaskCount: number
}

export interface CreateProjectInput {
  name: string
  key: string
  description?: string | null
  overviewMarkdown?: string
  tags?: string[]
  logo?: File | null
}

export interface UpdateProjectInput {
  name?: string
  description?: string | null
  overviewMarkdown?: string
  tags?: string[]
  expectedBackupIntervalHours?: number | null
  archived?: boolean
  clearLogo?: boolean
  logo?: File | null
}

export type ProjectMutationResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors?: Record<string, string> }

export type RawProject = Record<string, unknown>

function str(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback
}

function nullableStr(val: unknown): string | null {
  return typeof val === 'string' ? val : null
}

function nullableNum(val: unknown): number | null {
  return typeof val === 'number' ? val : null
}

export function mapProject(raw: RawProject): Project {
  return {
    id: Number(raw.id),
    name: str(raw.name),
    key: str(raw.key),
    emoji: str(raw.emoji, '📁'),
    description: nullableStr(raw.description),
    overviewMarkdown: str(raw.overviewMarkdown ?? raw.overview_markdown),
    logoPath: nullableStr(raw.logoPath ?? raw.logo_path),
    url: nullableStr(raw.url),
    hasTriggerToken: Boolean(raw.hasTriggerToken ?? raw.has_trigger_token),
    defaultStorageTargetId: nullableNum(
      raw.defaultStorageTargetId ?? raw.default_storage_target_id,
    ),
    backupSchedule: nullableStr(raw.backupSchedule ?? raw.backup_schedule),
    verificationSchedule: nullableStr(raw.verificationSchedule ?? raw.verification_schedule),
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    taskSeq: Number(raw.taskSeq ?? raw.task_seq ?? 0),
    archivedAt: nullableStr(raw.archivedAt ?? raw.archived_at),
    createdAt: str(raw.createdAt ?? raw.created_at),
    updatedAt: str(raw.updatedAt ?? raw.updated_at),
  }
}

export function mapProjectDetails(raw: RawProject): ProjectDetails {
  return {
    ...mapProject(raw),
    activeTaskCount: Number(raw.activeTaskCount ?? raw.active_task_count ?? 0),
    archivedTaskCount: Number(raw.archivedTaskCount ?? raw.archived_task_count ?? 0),
  }
}
