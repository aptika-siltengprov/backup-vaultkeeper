import { apiFetch } from '@/lib/http-client'
import type {
  CreateProjectInput,
  Project,
  ProjectDetails,
  UpdateProjectInput,
} from '../types/project'

type RawProject = Record<string, unknown>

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

function buildProjectFormData(input: Record<string, unknown>, logo?: File | null): FormData {
  const formData = new FormData()
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue
    if (Array.isArray(value)) {
      for (const item of value) {
        formData.append(key, String(item))
      }
    } else if (value === null) {
      formData.append(key, '')
    } else {
      formData.append(key, String(value))
    }
  }
  if (logo) {
    formData.append('logo', logo)
  }
  return formData
}

export async function listProjects(includeArchived = false): Promise<Project[]> {
  const query = includeArchived ? '?includeArchived=true' : ''
  const data = await apiFetch<RawProject[]>(`/api/projects${query}`)
  return data.map(mapProject)
}

export async function getProject(projectId: number): Promise<ProjectDetails> {
  const data = await apiFetch<RawProject>(`/api/projects/${projectId}`)
  return mapProjectDetails(data)
}

export async function createProject(input: CreateProjectInput): Promise<Project> {
  const { logo, ...rest } = input
  if (logo) {
    const data = await apiFetch<RawProject>('/api/projects', {
      method: 'POST',
      body: buildProjectFormData(rest, logo),
    })
    return mapProject(data)
  }

  const data = await apiFetch<RawProject>('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(rest),
  })
  return mapProject(data)
}

export async function updateProject(
  projectId: number,
  input: UpdateProjectInput,
): Promise<Project> {
  const { logo, ...rest } = input
  if (logo) {
    const data = await apiFetch<RawProject>(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: buildProjectFormData(rest, logo),
    })
    return mapProject(data)
  }

  const data = await apiFetch<RawProject>(`/api/projects/${projectId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(rest),
  })
  return mapProject(data)
}

export async function archiveProject(projectId: number): Promise<Project> {
  return updateProject(projectId, { archived: true })
}

export async function restoreProject(projectId: number): Promise<Project> {
  return updateProject(projectId, { archived: false })
}

export async function deleteProject(projectId: number): Promise<void> {
  await apiFetch<void>(`/api/projects/${projectId}`, { method: 'DELETE' })
}

export async function listProjectTags(): Promise<string[]> {
  const data = await apiFetch<{ tags: string[] }>('/api/projects/tags')
  return data.tags
}

export async function regenerateTriggerToken(projectId: number): Promise<{ triggerToken: string }> {
  return apiFetch<{ triggerToken: string }>(`/api/projects/${projectId}/trigger-token/regenerate`, {
    method: 'POST',
  })
}
