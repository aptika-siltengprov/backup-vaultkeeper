import { describe, it, expect, vi, beforeEach } from 'vitest'
import { logger } from './utils/logger.js'
import * as workerService from './services/uptime-worker-service.js'
import { startUptimeWorker, gracefulShutdown } from './uptime-worker.js'

describe('uptime-worker entrypoint lifecycle', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('runs worker cycle and records logger info', async () => {
    const cycleSpy = vi.spyOn(workerService, 'executeWorkerCycle').mockResolvedValue(2)
    const infoSpy = vi.spyOn(logger, 'info').mockReturnValue(logger)

    await startUptimeWorker({ runOnce: true })

    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining('Uptime worker started'),
      expect.any(String),
    )
    expect(cycleSpy).toHaveBeenCalled()
  })

  it('gracefully shuts down on signal without throwing', () => {
    const infoSpy = vi.spyOn(logger, 'info').mockReturnValue(logger)

    gracefulShutdown('SIGTERM', false)

    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining('%s received — shutting down uptime worker'),
      'SIGTERM',
    )
    expect(infoSpy).toHaveBeenCalledWith('Uptime worker stopped')
  })
})
