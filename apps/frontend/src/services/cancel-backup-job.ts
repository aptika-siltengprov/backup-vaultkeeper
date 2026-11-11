export type CancelBackupJobResult = { success: true } | { success: false; error: string }

export async function cancelBackupJob(
  appId: number,
  jobId: string,
): Promise<CancelBackupJobResult> {
  try {
    const response = await fetch(`/api/backup-jobs/${jobId}/cancel?app_id=${appId}`, {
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

    return { success: true }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
