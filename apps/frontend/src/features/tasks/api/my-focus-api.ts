import { getTodayLocalDateString } from '@/lib/task-constants'
import type { MyFocusResponse } from '../types/my-focus'

export async function fetchMyFocus(
  today: string = getTodayLocalDateString(),
  signal?: AbortSignal,
): Promise<MyFocusResponse> {
  const res = await fetch(`/api/my-focus?today=${encodeURIComponent(today)}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch My Focus')
  return (await res.json()) as MyFocusResponse
}
