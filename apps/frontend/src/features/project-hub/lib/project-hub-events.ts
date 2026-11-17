const PROJECT_HUB_CHANGED_EVENT = 'project-hub:changed'

export function notifyProjectHubChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PROJECT_HUB_CHANGED_EVENT))
  }
}

export function onProjectHubChanged(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(PROJECT_HUB_CHANGED_EVENT, listener)
  return () => window.removeEventListener(PROJECT_HUB_CHANGED_EVENT, listener)
}
