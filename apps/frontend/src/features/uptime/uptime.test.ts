import { describe, expect, it } from 'vitest'
import * as uptimeFeature from './index.js'

describe('features/uptime barrel export', () => {
  it('exports core APIs', () => {
    expect(typeof uptimeFeature.fetchUptimeOverview).toBe('function')
    expect(typeof uptimeFeature.fetchUptimeProjects).toBe('function')
    expect(typeof uptimeFeature.fetchUptimeMonitors).toBe('function')
    expect(typeof uptimeFeature.fetchUptimeIncidents).toBe('function')
    expect(typeof uptimeFeature.createUptimeMonitor).toBe('function')
    expect(typeof uptimeFeature.updateUptimeMonitor).toBe('function')
    expect(typeof uptimeFeature.deleteUptimeMonitor).toBe('function')
    expect(typeof uptimeFeature.createUptimeIncident).toBe('function')
    expect(typeof uptimeFeature.resolveUptimeIncident).toBe('function')
  })

  it('exports schemas and form adapters', () => {
    expect(typeof uptimeFeature.toMonitorPayload).toBe('function')
    expect(typeof uptimeFeature.toInitialMonitorState).toBe('function')
    expect(typeof uptimeFeature.monitorFormSchema).toBe('object')
  })

  it('exports page views and UI components', () => {
    expect(typeof uptimeFeature.HealthBadge).toBe('function')
    expect(typeof uptimeFeature.UptimeOverviewPage).toBe('function')
    expect(typeof uptimeFeature.UptimeProjectsPage).toBe('function')
    expect(typeof uptimeFeature.UptimeProjectDetailPage).toBe('function')
    expect(typeof uptimeFeature.UptimeMonitorsPage).toBe('function')
    expect(typeof uptimeFeature.UptimeMonitorDetailPage).toBe('function')
    expect(typeof uptimeFeature.UptimeIncidentsPage).toBe('function')
    expect(typeof uptimeFeature.UptimeIncidentDetailPage).toBe('function')
  })
})
