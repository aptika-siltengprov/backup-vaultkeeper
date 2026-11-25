import { config } from '../../../config/index.js'
import { validateUrlNotSSRF } from '../../../platform/index.js'
import { logger } from '../../../utils/logger.js'

const WEBHOOK_TIMEOUT_MS = 10_000
const DEFAULT_RETRY_DELAY_MS = 500

export type BackupAlertEvent =
  'backup_job_failed' | 'scheduled_trigger_rejected' | 'verification_failed' | 'backup_overdue'

export interface BackupAlertProject {
  id: number
  name: string
  key: string
}

export interface BackupAlertJobMeta {
  id: string | number
  status: string
  failureReason: string | null
  triggerSource: string
  errorMessage?: string | null
}

export interface BackupAlertVerificationMeta {
  totalChecked: number
  failedCount: number
  passedCount: number
  triggerSource: string
  jobIds: Array<string | number>
}

export interface BackupAlertOverdueMeta {
  overdueSince: string
}

export interface BackupAlertPayload {
  event: BackupAlertEvent
  severity: 'error' | 'warning'
  timestamp: string
  message: string
  project: BackupAlertProject
  job?: BackupAlertJobMeta
  verification?: BackupAlertVerificationMeta
  overdue?: BackupAlertOverdueMeta
}

export interface SendBackupAlertOptions {
  webhookUrl?: string
  webhookToken?: string
  retryDelayMs?: number
}

async function attemptDelivery(
  url: string,
  headers: Record<string, string>,
  body: string,
): Promise<{ ok: boolean; retryable: boolean; reason?: string }> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    })

    if (response.ok) {
      return { ok: true, retryable: false }
    }

    return {
      ok: false,
      retryable: response.status >= 500,
      reason: `HTTP ${response.status}`,
    }
  } catch (err) {
    return {
      ok: false,
      retryable: true,
      reason: err instanceof Error ? err.message : String(err),
    }
  }
}

export async function sendBackupAlert(
  payload: BackupAlertPayload,
  options?: SendBackupAlertOptions,
): Promise<void> {
  const webhookUrl =
    options && 'webhookUrl' in options ? options.webhookUrl : config.backupAlertWebhookUrl
  const trimmedUrl = webhookUrl?.trim()
  if (!trimmedUrl) {
    return
  }

  try {
    await validateUrlNotSSRF(trimmedUrl, {
      enabled: config.ssrfGuardEnabled,
      label: 'Backup alert webhook URL',
    })
  } catch (err) {
    logger.warn('Backup alert webhook URL blocked by SSRF guard', {
      event: payload.event,
      projectId: payload.project.id,
      projectKey: payload.project.key,
      reason: err instanceof Error ? err.message : String(err),
    })
    return
  }

  const webhookToken =
    options && 'webhookToken' in options ? options.webhookToken : config.backupAlertWebhookToken
  const retryDelayMs = options?.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (webhookToken?.trim()) {
    headers.Authorization = `Bearer ${webhookToken.trim()}`
  }

  const body = JSON.stringify(payload)
  const first = await attemptDelivery(trimmedUrl, headers, body)
  if (first.ok) {
    return
  }

  let finalReason = first.reason
  if (first.retryable) {
    if (retryDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs))
    }
    const second = await attemptDelivery(trimmedUrl, headers, body)
    if (second.ok) {
      return
    }
    finalReason = second.reason
  }

  logger.warn('Backup alert webhook delivery failed', {
    event: payload.event,
    projectId: payload.project.id,
    projectKey: payload.project.key,
    reason: finalReason,
  })
}
