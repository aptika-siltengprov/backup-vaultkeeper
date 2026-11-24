import { validateUrlNotSSRF } from '../../../platform/index.js'
import { config } from '../../../config/index.js'
import { logger } from '../../../utils/logger.js'

export interface TriggerResult {
  success: boolean
  status?: number
  error?: string
}

export async function sendTrigger(
  appUrl: string,
  triggerToken: string,
  jobId: string,
  storageTargetId: number,
  options?: { ssrfEnabled?: boolean },
): Promise<TriggerResult> {
  try {
    await validateUrlNotSSRF(appUrl, { enabled: options?.ssrfEnabled ?? config.ssrfGuardEnabled })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'App URL resolve check failed'
    logger.warn('Trigger SSRF check failed', { jobId, appUrl, error: message })
    return {
      success: false,
      status: undefined,
      error: message,
    }
  }

  const baseUrl = appUrl.replace(/\/+$/, '')
  const triggerEndpoint = `${baseUrl}/api/backup/trigger`
  logger.debug('Sending trigger HTTP request', {
    jobId,
    triggerEndpoint,
    storageTargetId,
  })

  try {
    const response = await fetch(triggerEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${triggerToken}`,
      },
      body: JSON.stringify({
        job_id: jobId,
        storage_target_id: storageTargetId,
      }),
      signal: AbortSignal.timeout(10_000),
      redirect: 'manual',
    })

    logger.debug('Trigger HTTP response received', {
      jobId,
      triggerEndpoint,
      status: response.status,
      ok: response.ok,
    })

    if (response.ok) {
      return { success: true, status: response.status }
    }

    if (response.status >= 300 && response.status < 400) {
      logger.warn('Trigger endpoint returned redirect', {
        jobId,
        triggerEndpoint,
        status: response.status,
      })
      return {
        success: false,
        status: response.status,
        error: `App returned a redirect (${response.status}) — trigger endpoint should not redirect`,
      }
    }

    const rawErrorText = await response.text().catch(() => '')
    const maxErrorBytes = 4096
    const errorText =
      Buffer.byteLength(rawErrorText, 'utf8') > maxErrorBytes
        ? `${Buffer.from(rawErrorText, 'utf8').subarray(0, maxErrorBytes).toString('utf8')}... (truncated)`
        : rawErrorText
    const errorMessage = errorText
      ? `App returned ${response.status}: ${errorText}`
      : `App returned ${response.status}`

    logger.warn('Trigger endpoint returned error status', {
      jobId,
      triggerEndpoint,
      status: response.status,
      error: errorMessage,
    })
    return { success: false, status: response.status, error: errorMessage }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logger.error('Trigger HTTP request failed', {
      jobId,
      triggerEndpoint,
      error: message,
    })
    return { success: false, status: undefined, error: `App unreachable: ${message}` }
  }
}
