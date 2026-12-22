import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { db } from '../../db.js'
import { getTargetSnapshot } from './dependency-targets.store.js'
import { createTarget } from './dependency-targets.write.js'
import { runDependencyScan } from './scanner.service.js'

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function createFixtureProject(): { rootDir: string; projectId: number } {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-osv-resilience-'))
  const now = new Date().toISOString()
  const info = db
    .prepare(
      `INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, created_at, updated_at)
       VALUES ('OSV Test Project', 'OSVT', '🛡️', '', 0, ?, ?)`,
    )
    .run(now, now)
  return { rootDir, projectId: Number(info.lastInsertRowid) }
}

function writeNodeApp(rootDir: string, deps: Record<string, string>): string {
  const appDir = path.join(rootDir, 'app')
  fs.mkdirSync(appDir, { recursive: true })
  fs.writeFileSync(
    path.join(appDir, 'package.json'),
    JSON.stringify({ name: 'osv-app', dependencies: deps }),
  )
  return appDir
}

function createNpmAndOsvFetch(options: {
  npm?: Record<string, { 'dist-tags'?: { latest?: string }; versions?: Record<string, unknown> }>
  osvBatch?: Record<string, string[]>
  osvVulns?: Record<string, unknown>
}): typeof fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url

    if (url.startsWith('https://registry.npmjs.org/')) {
      const pkgName = decodeURIComponent(url.replace('https://registry.npmjs.org/', ''))
      const data = options.npm?.[pkgName]
      if (!data) return createJsonResponse({ error: 'Not found' }, 404)
      return createJsonResponse(data)
    }

    if (url === 'https://api.osv.dev/v1/querybatch') {
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
        queries: Array<{ package: { name: string; ecosystem: string }; version: string }>
      }
      const results = body.queries.map((q) => {
        const key = `${q.package.name}@${q.version}`
        return { vulns: (options.osvBatch?.[key] ?? []).map((id) => ({ id })) }
      })
      return createJsonResponse({ results })
    }

    if (url.startsWith('https://api.osv.dev/v1/vulns/')) {
      const id = decodeURIComponent(url.replace('https://api.osv.dev/v1/vulns/', ''))
      const vuln = options.osvVulns?.[id]
      if (!vuln) return createJsonResponse({ error: 'Not found' }, 404)
      return createJsonResponse(vuln)
    }

    throw new Error(`Unexpected fetch URL in test: ${url}`)
  }
}

describe('OSV severity, fixed-version, reference URL, and outage resilience', () => {
  let rootDir: string
  let projectId: number

  beforeEach(() => {
    db.prepare('DELETE FROM dependency_vulnerabilities').run()
    db.prepare('DELETE FROM dependency_packages').run()
    db.prepare('DELETE FROM dependency_scans').run()
    db.prepare('DELETE FROM dependency_targets').run()
    db.prepare('DELETE FROM projects').run()

    const fixture = createFixtureProject()
    rootDir = fixture.rootDir
    projectId = fixture.projectId
  })

  afterEach(() => {
    fs.rmSync(rootDir, { recursive: true, force: true })
  })

  it('parses CVSS v3 and v4 vectors from top-level severity[] and affected[].severity when database_specific.severity is absent', async () => {
    const appDir = writeNodeApp(rootDir, {
      'pkg-crit': '1.0.0',
      'pkg-high': '1.0.0',
      'pkg-med': '1.0.0',
      'pkg-low': '1.0.0',
      'pkg-v4': '1.0.0',
    })

    const target = await createTarget(
      projectId,
      {
        name: 'CVSS App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const fetchImpl = createNpmAndOsvFetch({
      npm: {
        'pkg-crit': { 'dist-tags': { latest: '1.0.0' } },
        'pkg-high': { 'dist-tags': { latest: '1.0.0' } },
        'pkg-med': { 'dist-tags': { latest: '1.0.0' } },
        'pkg-low': { 'dist-tags': { latest: '1.0.0' } },
        'pkg-v4': { 'dist-tags': { latest: '1.0.0' } },
      },
      osvBatch: {
        'pkg-crit@1.0.0': ['OSV-CRIT'],
        'pkg-high@1.0.0': ['OSV-HIGH'],
        'pkg-med@1.0.0': ['OSV-MED'],
        'pkg-low@1.0.0': ['OSV-LOW'],
        'pkg-v4@1.0.0': ['OSV-V4'],
      },
      osvVulns: {
        // CVSS 3.1 base score 9.8 -> critical
        'OSV-CRIT': {
          id: 'OSV-CRIT',
          severity: [{ type: 'CVSS_V3', score: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H' }],
        },
        // CVSS 3.1 base score 7.5 -> high (from affected[].severity)
        'OSV-HIGH': {
          id: 'OSV-HIGH',
          affected: [
            {
              package: { name: 'pkg-high', ecosystem: 'npm' },
              severity: [
                { type: 'CVSS_V3', score: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N' },
              ],
            },
          ],
        },
        // CVSS 3.1 base score 5.3 -> medium
        'OSV-MED': {
          id: 'OSV-MED',
          severity: [{ type: 'CVSS_V3', score: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N' }],
        },
        // CVSS 3.1 base score 3.1 -> low
        'OSV-LOW': {
          id: 'OSV-LOW',
          severity: [{ type: 'CVSS_V3', score: 'CVSS:3.1/AV:N/AC:H/PR:H/UI:R/S:U/C:L/I:N/A:N' }],
        },
        // CVSS 4.0 vector with critical impact
        'OSV-V4': {
          id: 'OSV-V4',
          severity: [
            {
              type: 'CVSS_V4',
              score: 'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N',
            },
          ],
        },
      },
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    expect(scan.vuln_critical).toBe(2)
    expect(scan.vuln_high).toBe(1)
    expect(scan.vuln_medium).toBe(1)
    expect(scan.vuln_low).toBe(1)
    expect(scan.vuln_unknown).toBe(0)

    const snapshot = getTargetSnapshot(target.id)
    const byId = new Map(snapshot.vulnerabilities.map((v) => [v.advisory_id, v]))
    expect(byId.get('OSV-CRIT')?.severity).toBe('critical')
    expect(byId.get('OSV-HIGH')?.severity).toBe('high')
    expect(byId.get('OSV-MED')?.severity).toBe('medium')
    expect(byId.get('OSV-LOW')?.severity).toBe('low')
    expect(byId.get('OSV-V4')?.severity).toBe('critical')
  })

  it('performs a single bounded alias lookup on the first GHSA-* or CVE-* alias when an advisory omits severity', async () => {
    const appDir = writeNodeApp(rootDir, {
      'go-like-pkg': '1.0.0',
      'no-loop-pkg': '1.0.0',
    })

    const target = await createTarget(
      projectId,
      {
        name: 'Alias Fallback App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const requestedVulnIds: string[] = []
    const baseFetch = createNpmAndOsvFetch({
      npm: {
        'go-like-pkg': { 'dist-tags': { latest: '1.0.0' } },
        'no-loop-pkg': { 'dist-tags': { latest: '1.0.0' } },
      },
      osvBatch: {
        'go-like-pkg@1.0.0': ['GO-2024-0001'],
        'no-loop-pkg@1.0.0': ['GO-2024-0002'],
      },
      osvVulns: {
        'GO-2024-0001': {
          id: 'GO-2024-0001',
          aliases: ['BIT-go-2024-1', 'GHSA-abcd-efgh-1234', 'CVE-2024-9999'],
          summary: 'Go advisory without severity',
        },
        'GHSA-abcd-efgh-1234': {
          id: 'GHSA-abcd-efgh-1234',
          database_specific: { severity: 'HIGH' },
        },
        'GO-2024-0002': {
          id: 'GO-2024-0002',
          aliases: ['CVE-2024-1111', 'GHSA-zzzz-1111-2222'],
        },
        'CVE-2024-1111': {
          id: 'CVE-2024-1111',
          aliases: ['GHSA-zzzz-1111-2222'],
        },
        'GHSA-zzzz-1111-2222': {
          id: 'GHSA-zzzz-1111-2222',
          database_specific: { severity: 'CRITICAL' },
        },
      },
    })

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url.startsWith('https://api.osv.dev/v1/vulns/')) {
        requestedVulnIds.push(decodeURIComponent(url.replace('https://api.osv.dev/v1/vulns/', '')))
      }
      return baseFetch(input, init)
    }

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    const snapshot = getTargetSnapshot(target.id)
    const byId = new Map(snapshot.vulnerabilities.map((v) => [v.advisory_id, v]))
    expect(byId.get('GO-2024-0001')?.severity).toBe('high')
    // Bounded to first GHSA-*/CVE-* alias only — does not follow GHSA-zzzz-1111-2222 after CVE-2024-1111
    expect(byId.get('GO-2024-0002')?.severity).toBe('unknown')
    expect(requestedVulnIds).toContain('GHSA-abcd-efgh-1234')
    expect(requestedVulnIds).not.toContain('CVE-2024-9999')
    expect(requestedVulnIds).toContain('CVE-2024-1111')
    expect(requestedVulnIds).not.toContain('GHSA-zzzz-1111-2222')
  })

  it('selects the lowest SEMVER/ECOSYSTEM fixed version strictly greater than installed, ignoring GIT ranges, SHAs, and other ecosystems', async () => {
    const appDir = writeNodeApp(rootDir, {
      'range-pkg': '1.2.0',
      'sha-only-pkg': '1.2.0',
    })

    const target = await createTarget(
      projectId,
      {
        name: 'Fixed Version App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const fetchImpl = createNpmAndOsvFetch({
      npm: {
        'range-pkg': { 'dist-tags': { latest: '2.0.0' } },
        'sha-only-pkg': { 'dist-tags': { latest: '1.3.0' } },
      },
      osvBatch: {
        'range-pkg@1.2.0': ['OSV-RANGE'],
        'sha-only-pkg@1.2.0': ['OSV-SHA'],
      },
      osvVulns: {
        'OSV-RANGE': {
          id: 'OSV-RANGE',
          database_specific: { severity: 'HIGH' },
          affected: [
            {
              package: { name: 'range-pkg', ecosystem: 'Go' },
              ranges: [
                {
                  type: 'SEMVER',
                  events: [{ introduced: '0' }, { fixed: '1.2.1' }],
                },
              ],
            },
            {
              package: { name: 'range-pkg', ecosystem: 'npm' },
              ranges: [
                {
                  type: 'GIT',
                  events: [
                    { introduced: '0' },
                    { fixed: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef' },
                  ],
                },
                {
                  type: 'ECOSYSTEM',
                  events: [{ introduced: '0' }, { fixed: '0.9.5' }, { fixed: '1.2.0' }],
                },
                {
                  type: 'SEMVER',
                  events: [
                    { introduced: '0' },
                    { fixed: '2.0.0' },
                    { fixed: '1.2.5' },
                    { fixed: 'abcdef0123456789abcdef0123456789abcdef01' },
                  ],
                },
              ],
            },
          ],
        },
        'OSV-SHA': {
          id: 'OSV-SHA',
          database_specific: { severity: 'MEDIUM' },
          affected: [
            {
              package: { name: 'sha-only-pkg', ecosystem: 'npm' },
              ranges: [
                {
                  type: 'GIT',
                  events: [
                    { introduced: '0' },
                    { fixed: '0123456789abcdef0123456789abcdef01234567' },
                  ],
                },
              ],
            },
          ],
        },
      },
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    const snapshot = getTargetSnapshot(target.id)
    const byId = new Map(snapshot.vulnerabilities.map((v) => [v.advisory_id, v]))
    expect(byId.get('OSV-RANGE')?.fixed_version).toBe('1.2.5')
    expect(byId.get('OSV-SHA')?.fixed_version).toBeNull()
  })

  it('validates reference_url schemes to http:/https: and falls back to the canonical osv.dev URL', async () => {
    const appDir = writeNodeApp(rootDir, {
      'unsafe-ref-pkg': '1.0.0',
      'mixed-ref-pkg': '1.0.0',
    })

    const target = await createTarget(
      projectId,
      {
        name: 'Reference URL App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const fetchImpl = createNpmAndOsvFetch({
      npm: {
        'unsafe-ref-pkg': { 'dist-tags': { latest: '1.0.0' } },
        'mixed-ref-pkg': { 'dist-tags': { latest: '1.0.0' } },
      },
      osvBatch: {
        'unsafe-ref-pkg@1.0.0': ['OSV-UNSAFE'],
        'mixed-ref-pkg@1.0.0': ['OSV-MIXED'],
      },
      osvVulns: {
        'OSV-UNSAFE': {
          id: 'OSV-UNSAFE',
          database_specific: { severity: 'LOW' },
          references: [
            { type: 'ADVISORY', url: 'javascript:alert(1)' },
            { type: 'WEB', url: 'data:text/html,<script>alert(1)</script>' },
            { type: 'REPORT', url: 'file:///etc/passwd' },
          ],
        },
        'OSV-MIXED': {
          id: 'OSV-MIXED',
          database_specific: { severity: 'LOW' },
          references: [
            { type: 'ADVISORY', url: 'javascript:alert(1)' },
            { type: 'WEB', url: 'https://example.com/advisory/123' },
          ],
        },
      },
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    const snapshot = getTargetSnapshot(target.id)
    const byId = new Map(snapshot.vulnerabilities.map((v) => [v.advisory_id, v]))
    expect(byId.get('OSV-UNSAFE')?.reference_url).toBe('https://osv.dev/vulnerability/OSV-UNSAFE')
    expect(byId.get('OSV-MIXED')?.reference_url).toBe('https://example.com/advisory/123')
  })

  it('tolerates 404 responses for private/unpublished packages and missing OSV details', async () => {
    const appDir = writeNodeApp(rootDir, {
      'private-pkg-a': '1.0.0',
      'private-pkg-b': '1.0.0',
    })

    const target = await createTarget(
      projectId,
      {
        name: '404 Tolerance App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const fetchImpl = createNpmAndOsvFetch({
      npm: {}, // both return 404
      osvBatch: {
        'private-pkg-a@1.0.0': ['OSV-MISSING-1'],
        'private-pkg-b@1.0.0': ['OSV-MISSING-2'],
      },
      osvVulns: {}, // both return 404
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages).toHaveLength(2)
    expect(snapshot.packages.every((p) => p.latest_version === null)).toBe(true)
    expect(snapshot.vulnerabilities).toHaveLength(2)
  })

  it('fails the scan and preserves the last-known-good snapshot when >=50% of direct-package registry lookups fail transiently', async () => {
    const appDir = writeNodeApp(rootDir, {
      'pkg-a': '1.0.0',
      'pkg-b': '1.0.0',
    })

    const target = await createTarget(
      projectId,
      {
        name: 'Registry Outage App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    // Initial good scan with 1 minor outdated package
    const goodScan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createNpmAndOsvFetch({
        npm: {
          'pkg-a': { 'dist-tags': { latest: '1.1.0' } },
          'pkg-b': { 'dist-tags': { latest: '1.0.0' } },
        },
      }),
    })
    expect(goodScan.status).toBe('success')
    expect(goodScan.outdated_minor).toBe(1)

    // Outage scan: 1 of 2 (50%) fails with 429, 1 succeeds
    const outageFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url === 'https://registry.npmjs.org/pkg-a') {
        return createJsonResponse({ error: 'Too many requests' }, 429)
      }
      return createNpmAndOsvFetch({
        npm: { 'pkg-b': { 'dist-tags': { latest: '1.0.0' } } },
      })(input, init)
    }

    const failedScan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: outageFetch,
    })

    expect(failedScan.status).toBe('failed')
    expect(failedScan.error_message).toMatch(/registry/i)
    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.latest_scan?.id).toBe(failedScan.id)
    expect(snapshot.packages.find((p) => p.name === 'pkg-a')?.latest_version).toBe('1.1.0')
  })

  it('fails the scan and preserves the last-known-good snapshot when >=50% of matched OSV detail lookups fail transiently', async () => {
    const appDir = writeNodeApp(rootDir, {
      'vuln-a': '1.0.0',
      'vuln-b': '1.0.0',
    })

    const target = await createTarget(
      projectId,
      {
        name: 'OSV Outage App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const goodScan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createNpmAndOsvFetch({
        npm: {
          'vuln-a': { 'dist-tags': { latest: '1.0.0' } },
          'vuln-b': { 'dist-tags': { latest: '1.0.0' } },
        },
        osvBatch: {
          'vuln-a@1.0.0': ['OSV-A'],
          'vuln-b@1.0.0': ['OSV-B'],
        },
        osvVulns: {
          'OSV-A': { id: 'OSV-A', database_specific: { severity: 'CRITICAL' } },
          'OSV-B': { id: 'OSV-B', database_specific: { severity: 'HIGH' } },
        },
      }),
    })
    expect(goodScan.status).toBe('success')
    expect(goodScan.vuln_critical).toBe(1)

    // Outage scan: 1 of 2 (50%) OSV detail lookups throws network error
    const baseFetch = createNpmAndOsvFetch({
      npm: {
        'vuln-a': { 'dist-tags': { latest: '1.0.0' } },
        'vuln-b': { 'dist-tags': { latest: '1.0.0' } },
      },
      osvBatch: {
        'vuln-a@1.0.0': ['OSV-A'],
        'vuln-b@1.0.0': ['OSV-B'],
      },
      osvVulns: {
        'OSV-B': { id: 'OSV-B', database_specific: { severity: 'HIGH' } },
      },
    })

    const outageFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url === 'https://api.osv.dev/v1/vulns/OSV-A') {
        throw new Error('fetch failed: connection reset')
      }
      return baseFetch(input, init)
    }

    const failedScan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: outageFetch,
    })

    expect(failedScan.status).toBe('failed')
    expect(failedScan.error_message).toMatch(/osv/i)
    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.vulnerabilities.find((v) => v.advisory_id === 'OSV-A')?.severity).toBe(
      'critical',
    )
  })
})
