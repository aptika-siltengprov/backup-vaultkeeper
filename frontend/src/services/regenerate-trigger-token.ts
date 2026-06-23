export type RegenerateTriggerTokenResult =
  | { success: true; data: { triggerToken: string } }
  | { success: false; error: string }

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
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
