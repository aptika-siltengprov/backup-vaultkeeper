export interface SubmitAppInput {
  name: string
  url: string
  description?: string
  status: 'active' | 'inactive'
  tags: string[]
}

interface SubmitAppSuccess {
  success: true
}

interface SubmitAppError {
  success: false
  error: string
}

export type SubmitAppResult = SubmitAppSuccess | SubmitAppError

interface SubmitAppOptions {
  mode: 'create' | 'edit'
  appId?: number
  values: SubmitAppInput
  file: File | null
  clearLogo: boolean
  signal?: AbortSignal
}

export async function submitApp(options: SubmitAppOptions): Promise<SubmitAppResult> {
  const { mode, appId, values, file, clearLogo, signal } = options

  const url = mode === 'create' ? '/api/apps' : `/api/apps/${appId}`
  const method = mode === 'create' ? 'POST' : 'PUT'

  const hasFile = file instanceof File
  const headers: Record<string, string> = {}
  let body: BodyInit

  if (hasFile || clearLogo) {
    const formData = new FormData()
    if (hasFile) formData.append('logo', file)
    if (clearLogo) formData.append('clearLogo', 'true')
    formData.append('name', values.name)
    formData.append('url', values.url)
    if (values.description) formData.append('description', values.description)
    formData.append('status', values.status)
    formData.append('tags', JSON.stringify(values.tags))
    body = formData
  } else {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(values)
  }

  try {
    const response = await fetch(url, { method, headers, body, signal })

    if (!response.ok) {
      const errData = (await response.json()) as { message?: string }
      return { success: false, error: errData.message || 'Something went wrong' }
    }

    return { success: true }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
