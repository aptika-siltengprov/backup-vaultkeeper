import { describe, expect, it } from 'vitest'
import type { DependencyPackage, DependencyVulnerability } from '../types/dependency-types'
import {
  buildPackageScopeMap,
  DEFAULT_SNAPSHOT_FILTERS,
  filterPackages,
  filterVulnerabilities,
  getOutdatedTotal,
  getSeverityBadgeVariant,
  getVulnerabilityTotal,
  packageVersionKey,
} from './dependency-metrics'

function makePackage(overrides: Partial<DependencyPackage>): DependencyPackage {
  return {
    id: 1,
    targetId: 10,
    name: 'lodash',
    currentVersion: '4.17.20',
    latestVersion: '4.17.21',
    updateType: 'patch',
    isDirect: true,
    isDev: false,
    ecosystem: 'node',
    ...overrides,
  }
}

function makeVulnerability(overrides: Partial<DependencyVulnerability>): DependencyVulnerability {
  return {
    id: 1,
    targetId: 10,
    packageName: 'lodash',
    installedVersion: '4.17.20',
    advisoryId: 'GHSA-1',
    aliases: [],
    severity: 'high',
    fixedVersion: '4.17.21',
    summary: 'Prototype pollution',
    referenceUrl: null,
    ...overrides,
  }
}

describe('dependency-metrics', () => {
  it('sums vulnerability and outdated counts', () => {
    expect(
      getVulnerabilityTotal({
        vulnCritical: 1,
        vulnHigh: 2,
        vulnMedium: 3,
        vulnLow: 4,
        vulnUnknown: 5,
      }),
    ).toBe(15)

    expect(
      getOutdatedTotal({
        outdatedMajor: 1,
        outdatedMinor: 2,
        outdatedPatch: 3,
      }),
    ).toBe(6)
  })

  it('maps severity to badge variant', () => {
    expect(getSeverityBadgeVariant('critical')).toBe('destructive')
    expect(getSeverityBadgeVariant('high')).toBe('destructive')
    expect(getSeverityBadgeVariant('medium')).toBe('secondary')
    expect(getSeverityBadgeVariant('low')).toBe('outline')
    expect(getSeverityBadgeVariant('unknown')).toBe('outline')
  })

  it('builds package scope map with runtime taking precedence over dev', () => {
    const packages = [
      makePackage({ id: 1, name: 'zod', currentVersion: '3.22.0', isDev: true }),
      makePackage({ id: 2, name: 'zod', currentVersion: '3.22.0', isDev: false }),
      makePackage({ id: 3, name: 'vitest', currentVersion: '4.0.0', isDev: true }),
    ]
    const map = buildPackageScopeMap(packages)
    expect(map.get(packageVersionKey('zod', '3.22.0'))).toBe(false)
    expect(map.get(packageVersionKey('vitest', '4.0.0'))).toBe(true)
  })

  it('filters packages by search, update type, and scope', () => {
    const packages = [
      makePackage({ id: 1, name: 'express', updateType: 'major', isDev: false }),
      makePackage({ id: 2, name: 'vitest', updateType: 'minor', isDev: true }),
      makePackage({ id: 3, name: 'zod', updateType: 'none', isDev: false }),
    ]

    expect(
      filterPackages(packages, { ...DEFAULT_SNAPSHOT_FILTERS, search: 'EXP' }).map((p) => p.name),
    ).toEqual(['express'])
    expect(
      filterPackages(packages, { ...DEFAULT_SNAPSHOT_FILTERS, update: 'outdated' }).map(
        (p) => p.name,
      ),
    ).toEqual(['express', 'vitest'])
    expect(
      filterPackages(packages, { ...DEFAULT_SNAPSHOT_FILTERS, update: 'major' }).map((p) => p.name),
    ).toEqual(['express'])
    expect(
      filterPackages(packages, { ...DEFAULT_SNAPSHOT_FILTERS, scope: 'dev' }).map((p) => p.name),
    ).toEqual(['vitest'])
    expect(
      filterPackages(packages, { ...DEFAULT_SNAPSHOT_FILTERS, scope: 'runtime' }).map(
        (p) => p.name,
      ),
    ).toEqual(['express', 'zod'])
  })

  it('filters vulnerabilities by severity, scope, and search across package, advisory, and summary', () => {
    const packages = [
      makePackage({ id: 1, name: 'express', currentVersion: '4.0.0', isDev: false }),
      makePackage({ id: 2, name: 'vitest', currentVersion: '2.0.0', isDev: true }),
    ]
    const scopeMap = buildPackageScopeMap(packages)
    const vulns = [
      makeVulnerability({
        id: 1,
        packageName: 'express',
        installedVersion: '4.0.0',
        advisoryId: 'GHSA-EXPR',
        severity: 'critical',
        summary: 'Path traversal',
      }),
      makeVulnerability({
        id: 2,
        packageName: 'vitest',
        installedVersion: '2.0.0',
        advisoryId: 'GHSA-TEST',
        severity: 'low',
        summary: 'Dev-only issue',
      }),
      makeVulnerability({
        id: 3,
        packageName: 'unknown-pkg',
        installedVersion: '1.0.0',
        advisoryId: 'GHSA-UNK',
        severity: 'medium',
        summary: null,
      }),
    ]

    expect(
      filterVulnerabilities(
        vulns,
        { ...DEFAULT_SNAPSHOT_FILTERS, severity: ['critical'] },
        scopeMap,
      ).map((v) => v.id),
    ).toEqual([1])
    expect(
      filterVulnerabilities(vulns, { ...DEFAULT_SNAPSHOT_FILTERS, scope: 'dev' }, scopeMap).map(
        (v) => v.id,
      ),
    ).toEqual([2, 3])
    expect(
      filterVulnerabilities(vulns, { ...DEFAULT_SNAPSHOT_FILTERS, scope: 'runtime' }, scopeMap).map(
        (v) => v.id,
      ),
    ).toEqual([1, 3])
    expect(
      filterVulnerabilities(
        vulns,
        { ...DEFAULT_SNAPSHOT_FILTERS, search: 'traversal' },
        scopeMap,
      ).map((v) => v.id),
    ).toEqual([1])
    expect(
      filterVulnerabilities(
        vulns,
        { ...DEFAULT_SNAPSHOT_FILTERS, search: 'ghsa-test' },
        scopeMap,
      ).map((v) => v.id),
    ).toEqual([2])
  })
})
