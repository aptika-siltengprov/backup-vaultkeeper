import { describe, it, expect } from 'vitest'
import { mapUptimeProjectResponse } from './project.js'

describe('project type mappers', () => {
  it('maps project and service response', () => {
    const rawProject = {
      id: 1,
      name: 'Prod',
      slug: 'prod',
      description: 'Production',
      created_at: '2026-11-12T00:00:00.000Z',
      updated_at: '2026-11-12T00:00:00.000Z',
      health_state: 'DEGRADED' as const,
      services: [
        {
          id: 10,
          project_id: 1,
          name: 'Web',
          slug: 'web',
          description: null,
          created_at: '2026-11-12T00:00:00.000Z',
          updated_at: '2026-11-12T00:00:00.000Z',
          monitors_count: 2,
          health_state: 'UP' as const,
        },
      ],
    }

    const mapped = mapUptimeProjectResponse(rawProject)
    expect(mapped.id).toBe(1)
    expect(mapped.healthState).toBe('DEGRADED')
    expect(mapped.services[0].projectId).toBe(1)
    expect(mapped.services[0].monitorsCount).toBe(2)
  })

  it('maps project with services_count and monitors_count', () => {
    const rawProject = {
      id: 2,
      name: 'Backend',
      slug: 'backend',
      description: null,
      created_at: '2026-11-12T00:00:00.000Z',
      updated_at: '2026-11-12T00:00:00.000Z',
      health_state: 'DOWN' as const,
      services_count: 3,
      monitors_count: 8,
    }
    const mapped = mapUptimeProjectResponse(rawProject)
    expect(mapped.servicesCount).toBe(3)
    expect(mapped.monitorsCount).toBe(8)
    expect(mapped.healthState).toBe('DOWN')
  })

  it('maps project with undefined counts when neither counts nor services are provided', () => {
    const rawProject = {
      id: 2,
      name: 'Empty Project',
      slug: 'empty-project',
      description: null,
      created_at: '2026-11-12T00:00:00.000Z',
      updated_at: '2026-11-12T00:00:00.000Z',
    }
    const mapped = mapUptimeProjectResponse(rawProject)
    expect(mapped.servicesCount).toBeUndefined()
    expect(mapped.monitorsCount).toBeUndefined()
  })
})
