import { describe, it, expect } from 'vitest'
import { computeAggregateHealth } from './uptime-projects-service.js'
import type { MonitorState } from '../types/uptime-schemas.js'

describe('computeAggregateHealth', () => {
  it('returns UNKNOWN when no states are provided', () => {
    expect(computeAggregateHealth([])).toBe('UNKNOWN')
  })

  it('ignores PAUSED monitors when calculating aggregate health', () => {
    expect(computeAggregateHealth(['PAUSED', 'PAUSED'])).toBe('UNKNOWN')
    expect(computeAggregateHealth(['PAUSED', 'UP'])).toBe('UP')
    expect(computeAggregateHealth(['PAUSED', 'DEGRADED'])).toBe('DEGRADED')
    expect(computeAggregateHealth(['PAUSED', 'DOWN'])).toBe('DOWN')
  })

  it('strictly prioritizes DOWN over all other active states', () => {
    const states: MonitorState[] = ['UP', 'DEGRADED', 'UNKNOWN', 'DOWN']
    expect(computeAggregateHealth(states)).toBe('DOWN')
  })

  it('prioritizes UNKNOWN over DEGRADED and UP when no DOWN monitors exist', () => {
    expect(computeAggregateHealth(['UP', 'DEGRADED', 'UNKNOWN'])).toBe('UNKNOWN')
    expect(computeAggregateHealth(['UNKNOWN', 'UP'])).toBe('UNKNOWN')
  })

  it('prioritizes DEGRADED over UP when neither DOWN nor UNKNOWN exist', () => {
    expect(computeAggregateHealth(['UP', 'DEGRADED'])).toBe('DEGRADED')
    expect(computeAggregateHealth(['UP', 'UP', 'DEGRADED'])).toBe('DEGRADED')
  })

  it('returns UP when all non-paused monitors are UP', () => {
    expect(computeAggregateHealth(['UP'])).toBe('UP')
    expect(computeAggregateHealth(['UP', 'UP', 'PAUSED'])).toBe('UP')
  })
})
