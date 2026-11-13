import { describe, it, expect, vi, beforeEach } from 'vitest'
import { addUptimeIncidentNote } from './add-uptime-incident-note'

describe('addUptimeIncidentNote', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('adds note successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ message: 'Note added' }),
    } as Response)

    const res = await addUptimeIncidentNote(1, 'Investigating')
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.message).toBe('Note added')
    }
  })

  it('returns failure when adding note fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Incident resolved' }),
    } as Response)

    const res = await addUptimeIncidentNote(1, 'Note')
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Incident resolved')
    }
  })
})
