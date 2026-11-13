import type { RawUptimeProjectResponse, UptimeProject } from '@/types/uptime'
import { mapUptimeProjectResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'

export async function createUptimeProject(input: {
  name: string
  slug: string
  description?: string | null
}): Promise<MutationResult<UptimeProject>> {
  try {
    const res = await fetch('/api/uptime/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to create project',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeProjectResponse(body as RawUptimeProjectResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
