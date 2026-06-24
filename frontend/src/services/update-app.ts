import type { AppInput, AppResponse } from '@/types'
import { mapAppResponse } from '@/types'
import type { AppResult } from '@/services/types'

interface UpdateAppOptions {
  appId: number
  values: AppInput
  file: File | null
  clearLogo: boolean
  signal?: AbortSignal
}

export async function updateApp(options: UpdateAppOptions): Promise<AppResult> {
  const { appId, values, file, clearLogo, signal } = options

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
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
