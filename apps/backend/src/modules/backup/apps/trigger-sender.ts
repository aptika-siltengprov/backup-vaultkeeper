import { validateUrlNotSSRF } from '../../../services/ssrf-guard.js'
import { config } from '../../../config/index.js'

export interface TriggerResult {
  success: boolean
  status?: number
  error?: string
}

export async function sendTrigger(
  appUrl: string,
  triggerToken: string,
  jobId: string,
  callbackUrl: string,
  storageTargetId: number,
  options?: { ssrfEnabled?: boolean },
): Promise<TriggerResult> {
  try {
    await validateUrlNotSSRF(appUrl, { enabled: options?.ssrfEnabled ?? config.ssrfGuardEnabled })
  } catch (error) {
    return {
      success: false,
      status: undefined,
      error: error instanceof Error ? error.message : 'App URL resolve check failed',
    }
  }

  try {
    const response = await fetch(`${appUrl}/api/backup/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${triggerToken}`,
      },
      body: JSON.stringify({
        job_id: jobId,
        callback_url: callbackUrl,
        storage_target_id: storageTargetId,
      }),
      signal: AbortSignal.timeout(10_000),
      redirect: 'manual',
    })

    if (response.ok) {
      return { success: true, status: response.status }
    }

    if (response.status >= 300 && response.status < 400) {
      return {
        success: false,
        status: response.status,
        error: `App returned a redirect (${response.status}) — trigger endpoint should not redirect`,
      }
    }

    const errorText = await response.text().catch(() => '')
    const errorMessage = errorText
      ? `App returned ${response.status}: ${errorText}`
      : `App returned ${response.status}`

    return { success: false, status: response.status, error: errorMessage }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { success: false, status: undefined, error: `App unreachable: ${message}` }
  }
}
