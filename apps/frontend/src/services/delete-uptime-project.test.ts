import { describe, it, expect, vi, beforeEach } from 'vitest'
import { deleteUptimeProject } from './delete-uptime-project'

describe('deleteUptimeProject', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('deletes project successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ message: 'Project deleted' }),
    } as Response)

    const res = await deleteUptimeProject(1)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.message).toBe('Project deleted')
    }
  })

  it('returns failure on delete error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Cannot delete project with monitors' }),
    } as Response)

    const res = await deleteUptimeProject(1)
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Cannot delete project with monitors')
    }
  })
})
