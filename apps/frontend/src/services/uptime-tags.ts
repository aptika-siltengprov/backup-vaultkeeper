export async function fetchUptimeTags(signal?: AbortSignal): Promise<string[]> {
  const res = await fetch('/api/uptime/tags', { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime tags')
  }
  return (await res.json()) as string[]
}
