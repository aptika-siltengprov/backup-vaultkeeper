import { apiFetch } from '@/lib/http-client'
import {
  mapProject,
  type Project,
  type ProjectMutationResult,
  type RawProject,
} from '@/features/projects'

export interface UpdateProjectBackupConfigInput {
  url: string | null
  defaultStorageTargetId: number | null
  backupSchedule: string | null
  verificationSchedule: string | null
}

export type UpdateProjectBackupConfigResult =
  | { success: true; data: Project; triggerToken?: string }
  | { success: false; error: string; fieldErrors?: Record<string, string> }

export async function updateProjectBackupConfig(
  projectId: number,
  input: UpdateProjectBackupConfigInput,
): Promise<UpdateProjectBackupConfigResult> {
  try {
    const raw = await apiFetch<RawProject & { trigger_token?: string; triggerToken?: string }>(
      `/api/projects/${projectId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      },
    )
    const triggerToken =
      typeof raw.triggerToken === 'string'
        ? raw.triggerToken
        : typeof raw.trigger_token === 'string'
          ? raw.trigger_token
          : undefined
    return { success: true, data: mapProject(raw), triggerToken }
  } catch (err) {
    if (err instanceof Error) {
      const fieldErrors = (err as { fieldErrors?: Record<string, string> }).fieldErrors
      return { success: false, error: err.message, ...(fieldErrors ? { fieldErrors } : {}) }
    }
    return { success: false, error: 'Request failed' }
  }
}

export async function regenerateProjectTriggerToken(
  projectId: number,
): Promise<ProjectMutationResult<{ triggerToken: string }>> {
  try {
    const raw = await apiFetch<{ triggerToken?: string; trigger_token?: string }>(
      `/api/projects/${projectId}/trigger-token/regenerate`,
      { method: 'POST' },
    )
    const triggerToken = raw.triggerToken ?? raw.trigger_token ?? ''
    return { success: true, data: { triggerToken } }
  } catch (err) {
    if (err instanceof Error) {
      return { success: false, error: err.message }
    }
    return { success: false, error: 'Request failed' }
  }
}
