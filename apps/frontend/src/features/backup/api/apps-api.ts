import type { App, AppInput, AppResponse } from '../types/app'
import { mapAppResponse } from '../types/app'
import type { ActionResult, VoidResult } from '@/lib/api-types'
import { toServiceError } from '@/lib/service-error'

export type AppResult = ActionResult<App>

export interface CreateAppOptions {
  values: AppInput
  file: File | null
  signal?: AbortSignal
}

export interface UpdateAppOptions {
  appId: number
  values: AppInput
  file: File | null
  clearLogo: boolean
  signal?: AbortSignal
}

export interface DeleteAppOptions {
  appId: number
  signal?: AbortSignal
}

export type RegenerateTriggerTokenResult =
  { success: true; data: { triggerToken: string } } | { success: false; error: string }

export async function fetchApps(signal?: AbortSignal): Promise<App[]> {
  const res = await fetch('/api/projects', { signal })
  if (!res.ok) throw new Error('Failed to fetch apps')
  const data = (await res.json()) as AppResponse[]
  return data.map(mapAppResponse)
}

export async function fetchApp(id: number, signal?: AbortSignal): Promise<App> {
  const res = await fetch(`/api/apps/${id}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch app')
  const data = (await res.json()) as AppResponse
  return mapAppResponse(data)
}

export async function fetchTags(signal?: AbortSignal): Promise<string[]> {
  const res = await fetch('/api/apps/tags', { signal })
  if (!res.ok) throw new Error('Failed to fetch tags')
  return (await res.json()) as string[]
}

function buildAppFormData(values: AppInput, file: File | null, clearLogo?: boolean): FormData {
  const formData = new FormData()
  if (file instanceof File) {
    formData.append('logo', file)
  }
  if (clearLogo) {
    formData.append('clearLogo', 'true')
  }
  formData.append('name', values.name)
  formData.append('url', values.url)
  if (values.description) {
    formData.append('description', values.description)
  }
  formData.append('status', values.status)
  formData.append('tags', JSON.stringify(values.tags))
  if (values.defaultStorageTargetId !== undefined) {
    formData.append(
      'default_storage_target_id',
      values.defaultStorageTargetId === null ? '' : String(values.defaultStorageTargetId),
    )
  }
  if (values.backupSchedule !== undefined) {
    formData.append('backup_schedule', values.backupSchedule === null ? '' : values.backupSchedule)
  }
  if (values.verificationSchedule !== undefined) {
    formData.append(
      'verification_schedule',
      values.verificationSchedule === null ? '' : values.verificationSchedule,
    )
  }
  return formData
}

export async function createApp(options: CreateAppOptions): Promise<AppResult> {
  const { values, file, signal } = options
  const formData = buildAppFormData(values, file)

  try {
    const response = await fetch('/api/apps', {
      method: 'POST',
      body: formData,
      signal,
    })

    const data = await response.json()

    if (!response.ok) {
      const errData = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: errData.message || 'Something went wrong',
        fieldErrors: errData.fieldErrors,
      }
    }

    return {
      success: true,
      data: mapAppResponse(data as AppResponse),
    }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}

export async function updateApp(options: UpdateAppOptions): Promise<AppResult> {
  const { appId, values, file, clearLogo, signal } = options
  const formData = buildAppFormData(values, file, clearLogo)

  try {
    const response = await fetch(`/api/apps/${appId}`, {
      method: 'PUT',
      body: formData,
      signal,
    })

    const data = await response.json()

    if (!response.ok) {
      const errData = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: errData.message || 'Something went wrong',
        fieldErrors: errData.fieldErrors,
      }
    }

    return {
      success: true,
      data: mapAppResponse(data as AppResponse),
    }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}

export async function deleteApp(options: DeleteAppOptions): Promise<VoidResult> {
  const { appId, signal } = options

  try {
    const response = await fetch(`/api/apps/${appId}`, {
      method: 'DELETE',
      signal,
    })

    if (!response.ok) {
      const errData = (await response.json()) as { message?: string }
      return { success: false, error: errData.message || 'Failed to delete app' }
    }

    return { success: true }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}

export async function regenerateTriggerToken(appId: number): Promise<RegenerateTriggerTokenResult> {
  try {
    const response = await fetch(`/api/apps/${appId}/trigger-token/regenerate`, {
      method: 'POST',
    })

    if (!response.ok) {
      let errorMessage = 'Something went wrong'
      try {
        const errData = await response.json()
        errorMessage = errData.message || errorMessage
      } catch {
        errorMessage = `Request failed with status ${response.status}`
      }

      return { success: false, error: errorMessage }
    }

    const data = await response.json()

    return {
      success: true,
      data: { triggerToken: data.trigger_token as string },
    }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
