import { apiFetch } from '@/lib/http-client'
import {
  mapProject,
  mapProjectDetails,
  type CreateProjectInput,
  type Project,
  type ProjectDetails,
  type ProjectMutationResult,
  type RawProject,
  type UpdateProjectInput,
} from '../types/project'

export { mapProject, mapProjectDetails }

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

function toMutationError<T>(err: unknown): ProjectMutationResult<T> {
  if (err instanceof Error) {
    const fieldErrors = (err as { fieldErrors?: Record<string, string> }).fieldErrors
    return { success: false, error: err.message, ...(fieldErrors ? { fieldErrors } : {}) }
  }
  return { success: false, error: 'Request failed' }
}

async function sendProjectMutation(
  url: string,
  method: 'POST' | 'PATCH',
  input: Record<string, unknown>,
  logo?: File | null,
): Promise<ProjectMutationResult<Project>> {
  try {
    const data = logo
      ? await apiFetch<RawProject>(url, { method, body: buildProjectFormData(input, logo) })
      : await apiFetch<RawProject>(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        })
    return { success: true, data: mapProject(data) }
  } catch (err) {
    return toMutationError(err)
  }
}

export async function listProjects(
  includeArchived = false,
  signal?: AbortSignal,
): Promise<Project[]> {
  const query = includeArchived ? '?includeArchived=true' : ''
  const data = await apiFetch<RawProject[]>(`/api/projects${query}`, { signal })
  return data.map(mapProject)
}

export async function getProject(projectId: number, signal?: AbortSignal): Promise<ProjectDetails> {
  const data = await apiFetch<RawProject>(`/api/projects/${projectId}`, { signal })
  return mapProjectDetails(data)
}

export async function createProject(
  input: CreateProjectInput,
): Promise<ProjectMutationResult<Project>> {
  const { logo, ...rest } = input
  return sendProjectMutation('/api/projects', 'POST', rest, logo)
}

export async function updateProject(
  projectId: number,
  input: UpdateProjectInput,
): Promise<ProjectMutationResult<Project>> {
  const { logo, ...rest } = input
  return sendProjectMutation(`/api/projects/${projectId}`, 'PATCH', rest, logo)
}

export async function archiveProject(projectId: number): Promise<ProjectMutationResult<Project>> {
  return updateProject(projectId, { archived: true })
}

export async function restoreProject(projectId: number): Promise<ProjectMutationResult<Project>> {
  return updateProject(projectId, { archived: false })
}

export async function deleteProject(projectId: number): Promise<ProjectMutationResult<void>> {
  try {
    await apiFetch<void>(`/api/projects/${projectId}`, { method: 'DELETE' })
    return { success: true, data: undefined }
  } catch (err) {
    return toMutationError(err)
  }
}

export async function listProjectTags(signal?: AbortSignal): Promise<string[]> {
  const data = await apiFetch<{ tags: string[] }>('/api/projects/tags', { signal })
  return data.tags
}

export async function regenerateTriggerToken(
  projectId: number,
): Promise<ProjectMutationResult<{ triggerToken: string }>> {
  try {
    const data = await apiFetch<{ triggerToken: string }>(
      `/api/projects/${projectId}/trigger-token/regenerate`,
      { method: 'POST' },
    )
    return { success: true, data }
  } catch (err) {
    return toMutationError(err)
  }
}
