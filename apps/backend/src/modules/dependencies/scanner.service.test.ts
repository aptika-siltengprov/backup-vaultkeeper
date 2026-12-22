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

function createStubFetch(options: {
  npm?: Record<string, { 'dist-tags'?: { latest?: string }; versions?: Record<string, unknown> }>
  osvBatch?: Record<string, string[]>
  osvVulns?: Record<string, unknown>
}): typeof fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url

    if (url.startsWith('https://registry.npmjs.org/')) {
      const encoded = url.replace('https://registry.npmjs.org/', '')
      const pkgName = decodeURIComponent(encoded)
      const data = options.npm?.[pkgName]
      if (!data) {
        return createJsonResponse({ error: 'Not found' }, 404)
      }
      return createJsonResponse(data)
    }

    if (url === 'https://api.osv.dev/v1/querybatch') {
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
        queries: Array<{ package: { name: string; ecosystem: string }; version: string }>
      }
      const results = body.queries.map((q) => {
        const key = `${q.package.name}@${q.version}`
        const ids = options.osvBatch?.[key] ?? []
        return { vulns: ids.map((id) => ({ id })) }
      })
      return createJsonResponse({ results })
    }

    if (url.startsWith('https://api.osv.dev/v1/vulns/')) {
      const id = decodeURIComponent(url.replace('https://api.osv.dev/v1/vulns/', ''))
      const vuln = options.osvVulns?.[id]
      if (!vuln) {
        return createJsonResponse({ error: 'Not found' }, 404)
      }
      return createJsonResponse(vuln)
    }

    throw new Error(`Unexpected fetch URL in test: ${url}`)
  }
}

describe('Dependency Scan execution (real SQLite + fixture dirs + stubbed fetch)', () => {
  let rootDir: string
  let projectId: number

  beforeEach(() => {
    db.prepare('DELETE FROM dependency_vulnerabilities').run()
    db.prepare('DELETE FROM dependency_packages').run()
    db.prepare('DELETE FROM dependency_scans').run()
    db.prepare('DELETE FROM dependency_targets').run()
    db.prepare('DELETE FROM projects').run()

    rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-scan-fixtures-'))

    const now = new Date().toISOString()
    const info = db
      .prepare(
        `INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, created_at, updated_at)
         VALUES ('Scan Test Project', 'SCAN', '📦', '', 0, ?, ?)`,
      )
      .run(now, now)
    projectId = Number(info.lastInsertRowid)
  })

  afterEach(() => {
    fs.rmSync(rootDir, { recursive: true, force: true })
  })

  it('parses package-lock.json, classifies updates (skipping prereleases unless installed is prerelease), labels dev deps, and enriches OSV advisories', async () => {
    const appDir = path.join(rootDir, 'npm-app')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({
        name: 'npm-app',
        dependencies: {
          express: '^4.18.2',
          lodash: '^4.17.20',
          react: '^19.0.0-rc.1',
          zod: '^3.22.0',
        },
        devDependencies: {
          vitest: '^1.2.0',
        },
      }),
    )
    fs.writeFileSync(
      path.join(appDir, 'package-lock.json'),
      JSON.stringify({
        name: 'npm-app',
        lockfileVersion: 3,
        packages: {
          '': { name: 'npm-app', dependencies: { express: '^4.18.2' } },
          'node_modules/express': { version: '4.18.2' },
          'node_modules/lodash': { version: '4.17.20' },
          'node_modules/react': { version: '19.0.0-rc.1' },
          'node_modules/zod': { version: '3.22.0' },
          'node_modules/vitest': { version: '1.2.0', dev: true },
          'node_modules/semver-transitive': { version: '5.7.1' },
        },
      }),
    )

    const target = await createTarget(
      projectId,
      {
        name: 'NPM App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const stubFetch = createStubFetch({
      npm: {
        express: {
          'dist-tags': { latest: '5.0.0' },
          versions: { '4.18.2': {}, '5.0.0': {} },
        },
        lodash: {
          'dist-tags': { latest: '4.17.21' },
          versions: { '4.17.20': {}, '4.17.21': {} },
        },
        react: {
          'dist-tags': { latest: '19.0.0-rc.2' },
          versions: { '19.0.0-rc.1': {}, '19.0.0-rc.2': {} },
        },
        zod: {
          'dist-tags': { latest: '4.0.0-beta.1' },
          versions: { '3.22.0': {}, '3.23.8': {}, '4.0.0-beta.1': {} },
        },
        vitest: {
          'dist-tags': { latest: '1.6.0' },
          versions: { '1.2.0': {}, '1.6.0': {} },
        },
      },
      osvBatch: {
        'lodash@4.17.20': ['GHSA-xxxx-yyyy-zzzz'],
        'semver-transitive@5.7.1': ['GHSA-trans-0001'],
      },
      osvVulns: {
        'GHSA-xxxx-yyyy-zzzz': {
          id: 'GHSA-xxxx-yyyy-zzzz',
          aliases: ['CVE-2021-23337'],
          summary: 'Command injection in lodash',
          database_specific: { severity: 'HIGH' },
          affected: [
            {
              package: { name: 'lodash', ecosystem: 'npm' },
              ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '4.17.21' }] }],
            },
          ],
          references: [
            { type: 'ADVISORY', url: 'https://github.com/advisories/GHSA-xxxx-yyyy-zzzz' },
          ],
        },
        'GHSA-trans-0001': {
          id: 'GHSA-trans-0001',
          aliases: ['CVE-2022-25883'],
          summary: 'ReDoS in semver-transitive',
          database_specific: { severity: 'CRITICAL' },
          affected: [
            {
              package: { name: 'semver-transitive', ecosystem: 'npm' },
              ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '5.7.2' }] }],
            },
          ],
          references: [{ type: 'WEB', url: 'https://example.com/advisory' }],
        },
      },
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: stubFetch,
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBe('package-lock.json')
    expect(scan.total_packages).toBe(6)
    expect(scan.direct_packages).toBe(5)
    expect(scan.outdated_major).toBe(1) // express 4 -> 5
    expect(scan.outdated_minor).toBe(2) // zod 3.22.0 -> 3.23.8 (skipping 4.0.0-beta.1), vitest 1.2.0 -> 1.6.0
    expect(scan.outdated_patch).toBe(2) // lodash 4.17.20 -> 4.17.21, react 19.0.0-rc.1 -> 19.0.0-rc.2 (prerelease allowed)
    expect(scan.vuln_critical).toBe(1)
    expect(scan.vuln_high).toBe(1)

    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages).toHaveLength(6)
    expect(snapshot.packages.find((p) => p.name === 'vitest')).toMatchObject({
      is_direct: true,
      is_dev: true,
      update_type: 'minor',
      latest_version: '1.6.0',
    })
    expect(snapshot.packages.find((p) => p.name === 'zod')).toMatchObject({
      is_direct: true,
      is_dev: false,
      latest_version: '3.23.8',
      update_type: 'minor',
    })
    expect(snapshot.packages.find((p) => p.name === 'react')).toMatchObject({
      is_direct: true,
      latest_version: '19.0.0-rc.2',
      update_type: 'patch',
    })
    expect(snapshot.packages.find((p) => p.name === 'semver-transitive')).toMatchObject({
      is_direct: false,
      is_dev: false,
      update_type: 'none',
    })

    expect(snapshot.vulnerabilities).toHaveLength(2)
    expect(snapshot.vulnerabilities[0]).toMatchObject({
      package_name: 'semver-transitive',
      installed_version: '5.7.1',
      advisory_id: 'GHSA-trans-0001',
      aliases: ['CVE-2022-25883'],
      severity: 'critical',
      fixed_version: '5.7.2',
      summary: 'ReDoS in semver-transitive',
      reference_url: 'https://example.com/advisory',
    })
  })

  it('parses pnpm-lock.yaml including scoped packages and peer suffixes', async () => {
    const appDir = path.join(rootDir, 'pnpm-app')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({
        name: 'pnpm-app',
        dependencies: { '@tanstack/react-router': '^1.100.0' },
        devDependencies: { typescript: '^5.6.0' },
      }),
    )
    fs.writeFileSync(
      path.join(appDir, 'pnpm-lock.yaml'),
      `lockfileVersion: '9.0'
packages:
  '@tanstack/react-router@1.100.2(react@19.0.0)':
    resolution: {integrity: sha512-abc}
  'typescript@5.6.3':
    resolution: {integrity: sha512-def}
  'tiny-invariant@1.3.3':
    resolution: {integrity: sha512-ghi}
`,
    )

    const target = await createTarget(
      projectId,
      {
        name: 'PNPM App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: {
          '@tanstack/react-router': { 'dist-tags': { latest: '1.101.0' } },
          typescript: { 'dist-tags': { latest: '5.7.2' } },
        },
      }),
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBe('pnpm-lock.yaml')
    expect(scan.total_packages).toBe(3)
    expect(scan.direct_packages).toBe(2)

    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages.find((p) => p.name === '@tanstack/react-router')).toMatchObject({
      current_version: '1.100.2',
      latest_version: '1.101.0',
      update_type: 'minor',
      is_direct: true,
    })
    expect(snapshot.packages.find((p) => p.name === 'tiny-invariant')).toMatchObject({
      current_version: '1.3.3',
      is_direct: false,
    })
  })

  it('parses multi-document pnpm v12 lockfile, skips packageManagerDependencies doc, and derives dev scope from importers:', async () => {
    const appDir = path.join(rootDir, 'pnpm-v12-app')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({
        name: 'pnpm-v12-app',
        dependencies: { express: '^4.19.0' },
        devDependencies: { vitest: '^2.0.0' },
      }),
    )
    fs.writeFileSync(
      path.join(appDir, 'pnpm-lock.yaml'),
      `lockfileVersion: '9.0'

packageManagerDependencies:
  pnpm:
    specifier: 12.0.0
    version: 12.0.0

packages:

  pnpm@12.0.0:
    resolution: {integrity: sha512-pnpm}

---
lockfileVersion: '9.0'

settings:
  autoInstallPeers: true

importers:

  .:
    dependencies:
      express:
        specifier: ^4.19.0
        version: 4.19.2
    devDependencies:
      vitest:
        specifier: ^2.0.0
        version: 2.0.5(vite@5.4.0)

packages:

  express@4.19.2:
    resolution: {integrity: sha512-exp}

  vitest@2.0.5:
    resolution: {integrity: sha512-vit}

  vite@5.4.0:
    resolution: {integrity: sha512-vite}

  accepts@1.3.8:
    resolution: {integrity: sha512-acc}
`,
    )

    const target = await createTarget(
      projectId,
      {
        name: 'PNPM v12 App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: {
          express: { 'dist-tags': { latest: '4.21.0' } },
          vitest: { 'dist-tags': { latest: '2.1.0' } },
        },
      }),
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBe('pnpm-lock.yaml')
    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages.find((p) => p.name === 'pnpm')).toBeUndefined()
    expect(snapshot.packages.find((p) => p.name === 'express')).toMatchObject({
      current_version: '4.19.2',
      is_direct: true,
      is_dev: false,
    })
    expect(snapshot.packages.find((p) => p.name === 'vitest')).toMatchObject({
      current_version: '2.0.5',
      is_direct: true,
      is_dev: true,
    })
    expect(snapshot.packages.find((p) => p.name === 'accepts')).toMatchObject({
      current_version: '1.3.8',
      is_direct: false,
      is_dev: false,
    })
  })

  it('parses pnpm v5 slash-separated /pkg/ver keys', async () => {
    const appDir = path.join(rootDir, 'pnpm-v5-app')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({
        name: 'pnpm-v5-app',
        dependencies: { lodash: '^4.17.20' },
        devDependencies: { '@types/node': '^16.0.0' },
      }),
    )
    fs.writeFileSync(
      path.join(appDir, 'pnpm-lock.yaml'),
      `lockfileVersion: 5.3

dependencies:
  lodash: 4.17.21

devDependencies:
  '@types/node': 16.11.7

packages:

  /lodash/4.17.21:
    resolution: {integrity: sha512-lod}
    dev: false

  /@types/node/16.11.7:
    resolution: {integrity: sha512-types}
    dev: true

  /tiny-lru/8.0.1:
    resolution: {integrity: sha512-lru}
    dev: false
`,
    )

    const target = await createTarget(
      projectId,
      {
        name: 'PNPM v5 App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: {
          lodash: { 'dist-tags': { latest: '4.17.21' } },
          '@types/node': { 'dist-tags': { latest: '16.18.0' } },
        },
      }),
    })

    expect(scan.status).toBe('success')
    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages).toHaveLength(3)
    expect(snapshot.packages.find((p) => p.name === 'lodash')).toMatchObject({
      current_version: '4.17.21',
      is_direct: true,
      is_dev: false,
    })
    expect(snapshot.packages.find((p) => p.name === '@types/node')).toMatchObject({
      current_version: '16.11.7',
      is_direct: true,
      is_dev: true,
    })
    expect(snapshot.packages.find((p) => p.name === 'tiny-lru')).toMatchObject({
      current_version: '8.0.1',
      is_direct: false,
      is_dev: false,
    })
  })

  it('walks up from monorepo subpath to bounded repo root to locate workspace root lockfile', async () => {
    const repoDir = path.join(rootDir, 'monorepo')
    const appDir = path.join(repoDir, 'apps', 'web')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(repoDir, 'pnpm-lock.yaml'),
      `lockfileVersion: '9.0'

importers:
  apps/web:
    dependencies:
      zod:
        specifier: ^3.23.0
        version: 3.23.8

packages:
  zod@3.23.8:
    resolution: {integrity: sha512-zod}
  tiny-helper@1.0.0:
    resolution: {integrity: sha512-tiny}
`,
    )
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({
        name: 'web',
        dependencies: { zod: '^3.23.0' },
      }),
    )

    const target = await createTarget(
      projectId,
      {
        name: 'Monorepo Web',
        source_type: 'local',
        ecosystem: 'node',
        local_path: repoDir,
        subpath: 'apps/web',
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: { zod: { 'dist-tags': { latest: '3.24.0' } } },
      }),
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBe('pnpm-lock.yaml')
    expect(scan.total_packages).toBe(2)
    expect(scan.direct_packages).toBe(1)

    // Ensure walk-up stops at local_path boundary (does not escape into allowedRoots parent)
    const outsideRepo = path.join(rootDir, 'bounded-monorepo')
    const outsideApp = path.join(outsideRepo, 'apps', 'api')
    fs.mkdirSync(outsideApp, { recursive: true })
    fs.writeFileSync(
      path.join(rootDir, 'package-lock.json'),
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          '': { name: 'root-decoy' },
          'node_modules/decoy-pkg': { version: '9.9.9' },
        },
      }),
    )
    fs.writeFileSync(
      path.join(outsideApp, 'package.json'),
      JSON.stringify({ name: 'api', dependencies: { chalk: '^5.2.0' } }),
    )
    const boundedTarget = await createTarget(
      projectId,
      {
        name: 'Bounded Web',
        source_type: 'local',
        ecosystem: 'node',
        local_path: outsideRepo,
        subpath: 'apps/api',
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )
    const boundedScan = await runDependencyScan(boundedTarget.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: { chalk: { 'dist-tags': { latest: '5.3.0' } } },
      }),
    })
    expect(boundedScan.status).toBe('success')
    expect(boundedScan.lockfile_type).toBeNull()
    expect(getTargetSnapshot(boundedTarget.id).packages.map((p) => p.name)).toEqual(['chalk'])
  })

  it('parses yarn.lock v1 entries', async () => {
    const appDir = path.join(rootDir, 'yarn-app')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({
        name: 'yarn-app',
        dependencies: { axios: '^1.6.0' },
      }),
    )
    fs.writeFileSync(
      path.join(appDir, 'yarn.lock'),
      `# yarn lockfile v1

axios@^1.6.0:
  version "1.6.8"
  resolved "https://registry.yarnpkg.com/axios/-/axios-1.6.8.tgz"

"follow-redirects@^1.15.0":
  version "1.15.6"
  resolved "https://registry.yarnpkg.com/follow-redirects/-/follow-redirects-1.15.6.tgz"
`,
    )

    const target = await createTarget(
      projectId,
      {
        name: 'Yarn App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: { axios: { 'dist-tags': { latest: '1.7.0' } } },
      }),
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBe('yarn.lock')
    expect(scan.total_packages).toBe(2)

    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages.find((p) => p.name === 'axios')).toMatchObject({
      current_version: '1.6.8',
      latest_version: '1.7.0',
      update_type: 'minor',
      is_direct: true,
    })
    expect(snapshot.packages.find((p) => p.name === 'follow-redirects')).toMatchObject({
      current_version: '1.15.6',
      is_direct: false,
    })
  })

  it('distinguishes top-level direct packages from nested transitive versions and honors npm: aliases in package-lock.json', async () => {
    const appDir = path.join(rootDir, 'npm-nested-alias')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({
        name: 'npm-nested-alias',
        dependencies: {
          lodash: '^4.17.21',
          'my-minimist': 'npm:minimist@^1.2.5',
        },
      }),
    )
    fs.writeFileSync(
      path.join(appDir, 'package-lock.json'),
      JSON.stringify({
        name: 'npm-nested-alias',
        lockfileVersion: 3,
        packages: {
          '': {
            name: 'npm-nested-alias',
            dependencies: {
              lodash: '^4.17.21',
              'my-minimist': 'npm:minimist@^1.2.5',
            },
          },
          'node_modules/lodash': { version: '4.17.21' },
          'node_modules/some-parent': { version: '1.0.0' },
          'node_modules/some-parent/node_modules/lodash': { version: '3.10.1' },
          'node_modules/my-minimist': { name: 'minimist', version: '1.2.5' },
        },
      }),
    )

    const target = await createTarget(
      projectId,
      {
        name: 'NPM Nested & Alias',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: {
          lodash: { 'dist-tags': { latest: '4.17.21' } },
          minimist: { 'dist-tags': { latest: '1.2.8' } },
        },
        osvBatch: {
          'minimist@1.2.5': ['GHSA-alias-0001'],
        },
        osvVulns: {
          'GHSA-alias-0001': {
            id: 'GHSA-alias-0001',
            summary: 'Prototype pollution in minimist',
            database_specific: { severity: 'CRITICAL' },
            affected: [
              {
                package: { name: 'minimist', ecosystem: 'npm' },
                ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '1.2.6' }] }],
              },
            ],
          },
        },
      }),
    })

    expect(scan.status).toBe('success')
    expect(scan.direct_packages).toBe(2)
    expect(scan.outdated_major).toBe(0)
    expect(scan.outdated_patch).toBe(1) // minimist 1.2.5 -> 1.2.8
    expect(scan.vuln_critical).toBe(1)

    const snapshot = getTargetSnapshot(target.id)
    expect(
      snapshot.packages.find((p) => p.name === 'lodash' && p.current_version === '4.17.21'),
    ).toMatchObject({ is_direct: true })
    expect(
      snapshot.packages.find((p) => p.name === 'lodash' && p.current_version === '3.10.1'),
    ).toMatchObject({ is_direct: false })
    expect(snapshot.packages.find((p) => p.name === 'minimist')).toMatchObject({
      current_version: '1.2.5',
      latest_version: '1.2.8',
      update_type: 'patch',
      is_direct: true,
    })
    expect(snapshot.packages.find((p) => p.name === 'my-minimist')).toBeUndefined()
  })

  it('skips Yarn Berry @workspace:/0.0.0-use.local entries and resolves @npm: aliases', async () => {
    const appDir = path.join(rootDir, 'yarn-berry-app')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({
        name: 'yarn-berry-app',
        dependencies: {
          lodash: '^4.17.20',
          'my-qs': 'npm:qs@^6.11.0',
        },
      }),
    )
    fs.writeFileSync(
      path.join(appDir, 'yarn.lock'),
      `__metadata:
  version: 8

"@repo/web@workspace:apps/web":
  version: 0.0.0-use.local
  resolution: "@repo/web@workspace:apps/web"

"local-tool@workspace:.":
  version: 0.0.0-use.local
  resolution: "local-tool@workspace:."

"lodash@npm:^4.17.20":
  version: 4.17.21
  resolution: "lodash@npm:4.17.21"

"my-qs@npm:qs@^6.11.0":
  version: 6.11.2
  resolution: "qs@npm:6.11.2"
`,
    )

    const target = await createTarget(
      projectId,
      {
        name: 'Yarn Berry App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: {
          lodash: { 'dist-tags': { latest: '4.17.21' } },
          qs: { 'dist-tags': { latest: '6.12.0' } },
        },
      }),
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBe('yarn.lock')
    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages.map((p) => p.name).sort()).toEqual(['lodash', 'qs'])
    expect(snapshot.packages.find((p) => p.name === 'qs')).toMatchObject({
      current_version: '6.11.2',
      latest_version: '6.12.0',
      update_type: 'minor',
      is_direct: true,
    })
  })

  it('falls back to package.json-only when no lockfile exists', async () => {
    const appDir = path.join(rootDir, 'nolock-app')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({
        name: 'nolock-app',
        dependencies: { chalk: '^5.2.0' },
      }),
    )

    const target = await createTarget(
      projectId,
      {
        name: 'NoLock App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: { chalk: { 'dist-tags': { latest: '5.3.0' } } },
      }),
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBeNull()
    expect(scan.total_packages).toBe(1)
    expect(scan.outdated_minor).toBe(1)
  })

  it('handles union (|) and wildcard (x/*) version specifiers in lockfile-less fallback scans', async () => {
    const appDir = path.join(rootDir, 'semver-fallback-app')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({
        name: 'semver-fallback-app',
        dependencies: {
          chalk: '5.2.x',
          zod: '^3.22.0 || ^4.0.0',
          express: '4.*|5.*',
          'pure-wildcard': '*',
        },
      }),
    )

    const target = await createTarget(
      projectId,
      {
        name: 'SemVer Fallback App',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: {
          chalk: { 'dist-tags': { latest: '5.3.0' } },
          zod: { 'dist-tags': { latest: '3.23.8' } },
          express: { 'dist-tags': { latest: '4.21.0' } },
        },
      }),
    })

    expect(scan.status).toBe('success')
    expect(scan.total_packages).toBe(3)
    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages.find((p) => p.name === 'chalk')).toMatchObject({
      current_version: '5.2.0',
      latest_version: '5.3.0',
      update_type: 'minor',
    })
    expect(snapshot.packages.find((p) => p.name === 'zod')).toMatchObject({
      current_version: '3.22.0',
      latest_version: '3.23.8',
      update_type: 'minor',
    })
    expect(snapshot.packages.find((p) => p.name === 'express')).toMatchObject({
      current_version: '4.0.0',
      latest_version: '4.21.0',
      update_type: 'minor',
    })
  })

  it('preserves last successful snapshot when a subsequent scan fails and prunes history to 30 scans', async () => {
    const appDir = path.join(rootDir, 'resilient-app')
    fs.mkdirSync(appDir, { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({ name: 'resilient-app', dependencies: { lodash: '4.17.20' } }),
    )

    const target = await createTarget(
      projectId,
      {
        name: 'Resilient',
        source_type: 'local',
        ecosystem: 'node',
        local_path: appDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const firstScan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({
        npm: { lodash: { 'dist-tags': { latest: '4.17.21' } } },
      }),
    })
    expect(firstScan.status).toBe('success')

    // Re-validation at scan time catches changed allowedRoots
    const escapeScan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [path.join(rootDir, 'other-root')],
      fetchImpl: createStubFetch({}),
    })
    expect(escapeScan.status).toBe('failed')
    expect(escapeScan.error_message).toMatch(/DEPENDENCY_LOCAL_ROOTS/i)

    // Delete package.json to simulate missing manifest failure
    fs.unlinkSync(path.join(appDir, 'package.json'))
    const missingScan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl: createStubFetch({}),
    })
    expect(missingScan.status).toBe('failed')
    expect(missingScan.error_message).toMatch(/package\.json/i)

    // Last-known-good snapshot is preserved
    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages).toHaveLength(1)
    expect(snapshot.packages[0].name).toBe('lodash')
    expect(snapshot.target.last_scan_status).toBe('failed')

    // Seed 30 more scans to verify pruning keeps only 30
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({ name: 'resilient-app', dependencies: { lodash: '4.17.20' } }),
    )
    for (let i = 0; i < 30; i++) {
      await runDependencyScan(target.id, 'manual', {
        allowedRoots: [rootDir],
        fetchImpl: createStubFetch({
          npm: { lodash: { 'dist-tags': { latest: '4.17.21' } } },
        }),
      })
    }
    const afterPrune = getTargetSnapshot(target.id)
    expect(afterPrune.scans).toHaveLength(30)
  })
})
