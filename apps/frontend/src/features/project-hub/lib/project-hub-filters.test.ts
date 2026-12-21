import { describe, expect, it } from 'vitest'
import type { ProjectHubSummaryItem } from '../types/project-hub'
import {
  extractAvailableTags,
  filterAndSortProjects,
  getPinnedProjectsOrdered,
} from './project-hub-filters'

function makeProject(overrides: Partial<ProjectHubSummaryItem> = {}): ProjectHubSummaryItem {
  return {
    id: 1,
    name: 'Alpha',
    key: 'ALP',
    description: null,
    logoUrl: null,
    tags: [],
    updatedAt: '2026-11-17T00:00:00.000Z',
    pinned: false,
    pinnedAt: null,
    tasks: { activeCount: 0, overdueCount: 0, inProgressCount: 0, nextMilestone: null },
    backup: {
      configured: false,
      lastJobStatus: null,
      lastJobAt: null,
      nextScheduleRun: null,
      defaultStorageTargetName: null,
    },
    uptime: {
      configured: false,
      health: 'unknown',
      monitorsUp: 0,
      monitorsTotal: 0,
      openIncidents: 0,
    },
    dependencies: {
      configured: false,
      targetCount: 0,
      outdatedMajor: 0,
      outdatedMinor: 0,
      outdatedPatch: 0,
      vulnCritical: 0,
      vulnHigh: 0,
      vulnMedium: 0,
      vulnLow: 0,
      vulnUnknown: 0,
      lastScanStatus: null,
      lastScanAt: null,
    },
    ...overrides,
  }
}

describe('project-hub-filters', () => {
  const items: ProjectHubSummaryItem[] = [
    makeProject({
      id: 1,
      name: 'Zebra',
      key: 'ZEB',
      tags: ['infra', 'prod'],
      updatedAt: '2026-11-15T10:00:00.000Z',
      pinned: false,
      uptime: { configured: true, health: 'up', monitorsUp: 2, monitorsTotal: 2, openIncidents: 0 },
    }),
    makeProject({
      id: 2,
      name: 'Alpha',
      key: 'ALP',
      tags: ['core'],
      updatedAt: '2026-11-17T10:00:00.000Z',
      pinned: true,
      pinnedAt: '2026-11-17T09:00:00.000Z',
      uptime: {
        configured: true,
        health: 'down',
        monitorsUp: 0,
        monitorsTotal: 1,
        openIncidents: 1,
      },
    }),
    makeProject({
      id: 3,
      name: 'Beta',
      key: 'BET',
      tags: ['infra'],
      updatedAt: '2026-11-16T10:00:00.000Z',
      pinned: true,
      pinnedAt: '2026-11-16T09:00:00.000Z',
      uptime: {
        configured: true,
        health: 'degraded',
        monitorsUp: 1,
        monitorsTotal: 2,
        openIncidents: 0,
      },
    }),
  ]

  it('sorts default: pinned first, then by name', () => {
    const result = filterAndSortProjects(items, { search: '', tag: '', sort: 'default' })
    expect(result.map((p) => p.name)).toEqual(['Alpha', 'Beta', 'Zebra'])
  })

  it('sorts by name alphabetically regardless of pin', () => {
    const result = filterAndSortProjects(items, { search: '', tag: '', sort: 'name' })
    expect(result.map((p) => p.name)).toEqual(['Alpha', 'Beta', 'Zebra'])
  })

  it('sorts by recently updated descending', () => {
    const result = filterAndSortProjects(items, { search: '', tag: '', sort: 'updated' })
    expect(result.map((p) => p.name)).toEqual(['Alpha', 'Beta', 'Zebra'])
  })

  it('sorts by health worst-first (down -> degraded -> up -> unknown)', () => {
    const withUnknown = [
      ...items,
      makeProject({
        id: 4,
        name: 'Gamma',
        key: 'GAM',
        uptime: {
          configured: false,
          health: 'unknown',
          monitorsUp: 0,
          monitorsTotal: 0,
          openIncidents: 0,
        },
      }),
    ]
    const result = filterAndSortProjects(withUnknown, { search: '', tag: '', sort: 'health' })
    expect(result.map((p) => p.uptime.health)).toEqual(['down', 'degraded', 'up', 'unknown'])
  })

  it('filters by search matching name, key, or tag case-insensitively', () => {
    expect(
      filterAndSortProjects(items, { search: 'bet', tag: '', sort: 'default' }).map((p) => p.key),
    ).toEqual(['BET'])
    expect(
      filterAndSortProjects(items, { search: 'zeb', tag: '', sort: 'default' }).map((p) => p.key),
    ).toEqual(['ZEB'])
    expect(
      filterAndSortProjects(items, { search: 'prod', tag: '', sort: 'default' }).map((p) => p.key),
    ).toEqual(['ZEB'])
  })

  it('filters by selected tag', () => {
    const result = filterAndSortProjects(items, { search: '', tag: 'infra', sort: 'default' })
    expect(result.map((p) => p.name)).toEqual(['Beta', 'Zebra'])
  })

  it('extracts sorted unique tags', () => {
    expect(extractAvailableTags(items)).toEqual(['core', 'infra', 'prod'])
  })

  it('returns pinned projects ordered by pin time (oldest pin first)', () => {
    const pinned = getPinnedProjectsOrdered(items)
    expect(pinned.map((p) => p.name)).toEqual(['Beta', 'Alpha'])
  })
})
