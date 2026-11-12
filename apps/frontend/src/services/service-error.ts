export function toServiceError(err: unknown): { success: false; error: string } {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return { success: false, error: 'Request was cancelled' }
  }
  return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
}
