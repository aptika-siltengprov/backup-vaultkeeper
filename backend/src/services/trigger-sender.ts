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
): Promise<TriggerResult> {
  try {
    const response = await fetch(`${appUrl}/api/backup/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${triggerToken}`,
      },
      body: JSON.stringify({ job_id: jobId, callback_url: callbackUrl }),
      signal: AbortSignal.timeout(10_000),
    })

    if (response.ok) {
      return { success: true, status: response.status }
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
