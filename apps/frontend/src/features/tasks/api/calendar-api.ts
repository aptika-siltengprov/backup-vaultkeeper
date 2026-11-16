import type { CalendarQueryParams, CalendarResponse } from '../types'

export async function fetchCalendar(params: CalendarQueryParams): Promise<CalendarResponse> {
  const search = new URLSearchParams({
    from: params.from,
    to: params.to,
  })
  if (params.projectId !== undefined) {
    search.set('projectId', String(params.projectId))
  }
  if (params.includeDone) {
    search.set('includeDone', 'true')
  }

  const res = await fetch(`/api/tasks/calendar?${search.toString()}`, {
    credentials: 'include',
  })
  if (!res.ok) {
    throw new Error('Failed to fetch calendar items')
  }
  return res.json() as Promise<CalendarResponse>
}
