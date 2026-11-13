import type {
  CreateProjectInput,
  Project,
  ProjectDetails,
  UpdateProjectInput,
} from '../types/project'
import type { ActionResult, VoidResult } from '@/lib/api-types'
import { toServiceError } from '@/lib/service-error'

export type ProjectResult = ActionResult<Project>
export type DeleteProjectResult = VoidResult

export async function fetchProjects(
  includeArchived = false,
  signal?: AbortSignal,
): Promise<Project[]> {
  const query = includeArchived ? '?includeArchived=true' : ''
  const res = await fetch(`/api/projects${query}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch projects')
  return (await res.json()) as Project[]
}

export async function fetchProject(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectDetails> {
  const res = await fetch(`/api/projects/${projectId}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch project')
  return (await res.json()) as ProjectDetails
}

export async function createProject(
  input: CreateProjectInput,
  signal?: AbortSignal,
): Promise<ProjectResult> {
  try {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
      }
      const message = errData.message || 'Failed to create project'
      const fieldErrors =
        res.status === 409 ? { ...errData.fieldErrors, key: [message] } : errData.fieldErrors
      return {
        success: false,
        error: message,
        fieldErrors,
      }
    }

    const data = await res.json()
    return {
      success: true,
      data: data as Project,
    }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}

export async function updateProject(
  projectId: number,
  input: UpdateProjectInput,
  signal?: AbortSignal,
): Promise<ProjectResult> {
  try {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error: errData.message || 'Failed to update project',
        fieldErrors: errData.fieldErrors,
      }
    }

    const data = await res.json()
    return {
      success: true,
      data: data as Project,
    }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}

export async function deleteProject(
  projectId: number,
  signal?: AbortSignal,
): Promise<DeleteProjectResult> {
  try {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: 'DELETE',
      signal,
    })

    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { message?: string }
      return {
        success: false,
        error: data.message || 'Failed to delete project',
      }
    }

    return { success: true }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
