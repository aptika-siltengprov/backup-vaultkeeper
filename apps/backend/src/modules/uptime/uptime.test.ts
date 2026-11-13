import { describe, it, expect } from 'vitest'
import * as uptimeModule from './index.js'

describe('modules/uptime public facade', () => {
  it('exports combined uptimeRouter and sub-routers', () => {
    expect(uptimeModule.uptimeRouter).toBeDefined()
    expect(typeof uptimeModule.uptimeRouter).toBe('function')
    expect(uptimeModule.uptimeOverviewRouter).toBeDefined()
    expect(uptimeModule.uptimeProjectsRouter).toBeDefined()
    expect(uptimeModule.uptimeMonitorsRouter).toBeDefined()
    expect(uptimeModule.uptimeIncidentsRouter).toBeDefined()
  })

  it('exports worker and scheduler service functions', () => {
    expect(typeof uptimeModule.executeUptimeSchedulerTick).toBe('function')
    expect(typeof uptimeModule.executeWorkerCycle).toBe('function')
    expect(typeof uptimeModule.claimQueueBatch).toBe('function')
    expect(typeof uptimeModule.processQueueItem).toBe('function')
    expect(typeof uptimeModule.recordWorkerHeartbeat).toBe('function')
    expect(typeof uptimeModule.buildProbeTarget).toBe('function')
  })

  it('exports probes and assertions functions', () => {
    expect(typeof uptimeModule.executeProbe).toBe('function')
    expect(typeof uptimeModule.executeCheckCycle).toBe('function')
    expect(typeof uptimeModule.evaluateAssertions).toBe('function')
    expect(typeof uptimeModule.evaluateStatusCodeRule).toBe('function')
  })

  it('exports domain stores and seed functions', () => {
    expect(typeof uptimeModule.listProjects).toBe('function')
    expect(typeof uptimeModule.listMonitors).toBe('function')
    expect(typeof uptimeModule.listIncidents).toBe('function')
    expect(typeof uptimeModule.getUptimeOverview).toBe('function')
    expect(typeof uptimeModule.seedUptimeDomain).toBe('function')
    expect(typeof uptimeModule.seedUptime).toBe('function')
  })
})
