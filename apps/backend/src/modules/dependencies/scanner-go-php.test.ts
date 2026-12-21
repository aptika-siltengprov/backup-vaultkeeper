import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { db } from '../../db.js'
import { createTarget, getTargetSnapshot, runDependencyScan } from './index.js'

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function createTextResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/plain' },
  })
}

function createEcosystemStubFetch(options: {
  goLatest?: Record<string, { Version: string }>
  goList?: Record<string, string[]>
  packagist?: Record<string, Array<{ version: string }>>
  osvBatch?: Record<string, string[]>
  osvVulns?: Record<string, unknown>
}): { fetchImpl: typeof fetch; osvEcosystems: string[] } {
  const osvEcosystems: string[] = []

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url

    if (url.startsWith('https://proxy.golang.org/')) {
      const rest = url.replace('https://proxy.golang.org/', '')
      if (rest.endsWith('/@latest')) {
        const modPath = rest.slice(0, -'/@latest'.length)
        const data = options.goLatest?.[modPath]
        if (!data) return createTextResponse('not found', 404)
        return createJsonResponse(data)
      }
      if (rest.endsWith('/@v/list')) {
        const modPath = rest.slice(0, -'/@v/list'.length)
        const versions = options.goList?.[modPath]
        if (!versions) return createTextResponse('not found', 404)
        return createTextResponse(versions.join('\n'))
      }
    }

    if (url.startsWith('https://repo.packagist.org/p2/')) {
      const pkgName = url.replace('https://repo.packagist.org/p2/', '').replace(/\.json$/, '')
      const versions = options.packagist?.[pkgName]
      if (!versions) return createJsonResponse({ error: 'Not found' }, 404)
      return createJsonResponse({ packages: { [pkgName]: versions } })
    }

    if (url === 'https://api.osv.dev/v1/querybatch') {
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
        queries: Array<{ package: { name: string; ecosystem: string }; version: string }>
      }
      for (const q of body.queries) {
        osvEcosystems.push(q.package.ecosystem)
      }
      const results = body.queries.map((q) => {
        const key = `${q.package.ecosystem}:${q.package.name}@${q.version}`
        const ids = options.osvBatch?.[key] ?? []
        return { vulns: ids.map((id) => ({ id })) }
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

  return { fetchImpl, osvEcosystems }
}

describe('Go & PHP Dependency Scan execution (real SQLite + fixture dirs + stubbed fetch)', () => {
  let rootDir: string
  let projectId: number

  beforeEach(() => {
    db.prepare('DELETE FROM dependency_vulnerabilities').run()
    db.prepare('DELETE FROM dependency_packages').run()
    db.prepare('DELETE FROM dependency_scans').run()
    db.prepare('DELETE FROM dependency_targets').run()
    db.prepare('DELETE FROM projects').run()

    rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-go-php-fixtures-'))

    const now = new Date().toISOString()
    const info = db
      .prepare(
        `INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, created_at, updated_at)
         VALUES ('Multi-Eco Project', 'MULTI', '🧰', '', 0, ?, ?)`,
      )
      .run(now, now)
    projectId = Number(info.lastInsertRowid)
  })

  afterEach(() => {
    fs.rmSync(rootDir, { recursive: true, force: true })
  })

  it('parses go.mod and go.sum, queries Go module proxy (encoding uppercase), classifies SemVer updates, and queries OSV.dev with Go ecosystem', async () => {
    const goDir = path.join(rootDir, 'go-svc')
    fs.mkdirSync(goDir, { recursive: true })
    fs.writeFileSync(
      path.join(goDir, 'go.mod'),
      `module example.com/myservice

go 1.22

require github.com/Azure/azure-sdk-for-go v1.2.3

require (
\tgithub.com/gin-gonic/gin v1.9.1
\tgithub.com/stretchr/testify v1.8.2
\tgolang.org/x/net v0.17.0 // indirect
)
`,
    )
    fs.writeFileSync(
      path.join(goDir, 'go.sum'),
      `github.com/Azure/azure-sdk-for-go v1.2.3 h1:abc=
github.com/Azure/azure-sdk-for-go v1.2.3/go.mod h1:def=
github.com/gin-gonic/gin v1.9.1 h1:ghi=
github.com/stretchr/testify v1.8.2 h1:jkl=
golang.org/x/net v0.17.0 h1:mno=
golang.org/x/text v0.13.0 h1:pqr=
`,
    )

    const target = createTarget(
      projectId,
      {
        name: 'Go API',
        source_type: 'local',
        ecosystem: 'go',
        local_path: goDir,
        schedule: 'manual',
      },
      [rootDir],
    )

    const { fetchImpl, osvEcosystems } = createEcosystemStubFetch({
      goLatest: {
        'github.com/!azure/azure-sdk-for-go': { Version: 'v2.0.0' },
        'github.com/gin-gonic/gin': { Version: 'v1.10.0' },
        'github.com/stretchr/testify': { Version: 'v1.8.4' },
      },
      osvBatch: {
        'Go:golang.org/x/net@0.17.0': ['GO-2023-2102'],
      },
      osvVulns: {
        'GO-2023-2102': {
          id: 'GO-2023-2102',
          aliases: ['CVE-2023-44487'],
          summary: 'HTTP/2 rapid reset DoS in golang.org/x/net',
          database_specific: { severity: 'HIGH' },
          affected: [
            {
              package: { name: 'golang.org/x/net', ecosystem: 'Go' },
              ranges: [{ events: [{ introduced: '0' }, { fixed: '0.17.1' }] }],
            },
          ],
          references: [{ type: 'ADVISORY', url: 'https://pkg.go.dev/vuln/GO-2023-2102' }],
        },
      },
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBe('go.sum')
    expect(scan.direct_packages).toBe(3)
    expect(scan.total_packages).toBe(5)
    expect(scan.outdated_major).toBe(1)
    expect(scan.outdated_minor).toBe(1)
    expect(scan.outdated_patch).toBe(1)
    expect(scan.vuln_high).toBe(1)
    expect(osvEcosystems.every((e) => e === 'Go')).toBe(true)

    const snapshot = getTargetSnapshot(target.id)
    const gin = snapshot.packages.find((p) => p.name === 'github.com/gin-gonic/gin')
    expect(gin).toMatchObject({
      current_version: '1.9.1',
      latest_version: '1.10.0',
      update_type: 'minor',
      is_direct: true,
      is_dev: false,
      ecosystem: 'go',
    })

    const xText = snapshot.packages.find((p) => p.name === 'golang.org/x/text')
    expect(xText).toMatchObject({
      current_version: '0.13.0',
      is_direct: false,
      is_dev: false,
      ecosystem: 'go',
    })

    expect(snapshot.vulnerabilities).toHaveLength(1)
    expect(snapshot.vulnerabilities[0]).toMatchObject({
      package_name: 'golang.org/x/net',
      installed_version: '0.17.0',
      advisory_id: 'GO-2023-2102',
      aliases: ['CVE-2023-44487'],
      severity: 'high',
      fixed_version: '0.17.1',
      summary: 'HTTP/2 rapid reset DoS in golang.org/x/net',
      reference_url: 'https://pkg.go.dev/vuln/GO-2023-2102',
    })
  })

  it('falls back cleanly to go.mod when go.sum is absent and skips prerelease @latest in favor of @v/list stable version', async () => {
    const goDir = path.join(rootDir, 'go-no-sum')
    fs.mkdirSync(goDir, { recursive: true })
    fs.writeFileSync(
      path.join(goDir, 'go.mod'),
      `module example.com/simple

go 1.22

require (
\tgithub.com/gin-gonic/gin v1.9.1
\tgithub.com/spf13/cobra v1.7.0
)
`,
    )

    const target = createTarget(
      projectId,
      {
        name: 'Go No Sum',
        source_type: 'local',
        ecosystem: 'go',
        local_path: goDir,
        schedule: 'manual',
      },
      [rootDir],
    )

    const { fetchImpl } = createEcosystemStubFetch({
      goLatest: {
        'github.com/gin-gonic/gin': { Version: 'v1.10.0-rc.1' },
        'github.com/spf13/cobra': { Version: 'v1.8.1' },
      },
      goList: {
        'github.com/gin-gonic/gin': ['v1.9.1', 'v1.9.2', 'v1.10.0-rc.1'],
      },
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBeNull()
    expect(scan.direct_packages).toBe(2)
    expect(scan.total_packages).toBe(2)
    expect(scan.outdated_minor).toBe(1)
    expect(scan.outdated_patch).toBe(1)

    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages.find((p) => p.name === 'github.com/gin-gonic/gin')).toMatchObject({
      latest_version: '1.9.2',
      update_type: 'patch',
    })
  })

  it('parses composer.json and composer.lock, excludes platform entries, labels require-dev as dev, queries Packagist, and queries OSV.dev with Packagist ecosystem', async () => {
    const phpDir = path.join(rootDir, 'php-app')
    fs.mkdirSync(phpDir, { recursive: true })
    fs.writeFileSync(
      path.join(phpDir, 'composer.json'),
      JSON.stringify({
        name: 'acme/php-app',
        require: {
          php: '>=8.2',
          'ext-json': '*',
          'ext-mbstring': '*',
          'lib-openssl': '*',
          'laravel/framework': '^10.0',
          'guzzlehttp/guzzle': '^7.5',
        },
        'require-dev': {
          'phpunit/phpunit': '^10.5',
        },
      }),
    )
    fs.writeFileSync(
      path.join(phpDir, 'composer.lock'),
      JSON.stringify({
        packages: [
          { name: 'laravel/framework', version: 'v10.48.0' },
          { name: 'guzzlehttp/guzzle', version: '7.5.0' },
          { name: 'symfony/http-foundation', version: 'v6.4.1' },
        ],
        'packages-dev': [
          { name: 'phpunit/phpunit', version: '10.5.1' },
          { name: 'sebastian/diff', version: '5.0.3' },
        ],
      }),
    )

    const target = createTarget(
      projectId,
      {
        name: 'PHP API',
        source_type: 'local',
        ecosystem: 'php',
        local_path: phpDir,
        schedule: 'manual',
      },
      [rootDir],
    )

    const { fetchImpl, osvEcosystems } = createEcosystemStubFetch({
      packagist: {
        'laravel/framework': [{ version: 'v11.5.0' }, { version: 'v10.48.10' }],
        'guzzlehttp/guzzle': [{ version: '7.8.1' }, { version: '7.9.0-beta1' }],
        'phpunit/phpunit': [{ version: '10.5.5' }],
      },
      osvBatch: {
        'Packagist:symfony/http-foundation@6.4.1': ['GHSA-php-0001'],
      },
      osvVulns: {
        'GHSA-php-0001': {
          id: 'GHSA-php-0001',
          aliases: ['CVE-2024-99999'],
          summary: 'HTTP header bypass in symfony/http-foundation',
          database_specific: { severity: 'CRITICAL' },
          affected: [
            {
              package: { name: 'symfony/http-foundation', ecosystem: 'Packagist' },
              ranges: [{ events: [{ introduced: '6.0.0' }, { fixed: '6.4.2' }] }],
            },
          ],
          references: [{ type: 'ADVISORY', url: 'https://github.com/advisories/GHSA-php-0001' }],
        },
      },
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBe('composer.lock')
    expect(scan.direct_packages).toBe(3)
    expect(scan.total_packages).toBe(5)
    expect(scan.outdated_major).toBe(1)
    expect(scan.outdated_minor).toBe(1)
    expect(scan.outdated_patch).toBe(1)
    expect(scan.vuln_critical).toBe(1)
    expect(osvEcosystems.every((e) => e === 'Packagist')).toBe(true)

    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages.some((p) => p.name === 'php' || p.name.startsWith('ext-'))).toBe(false)

    expect(snapshot.packages.find((p) => p.name === 'laravel/framework')).toMatchObject({
      current_version: '10.48.0',
      latest_version: '11.5.0',
      update_type: 'major',
      is_direct: true,
      is_dev: false,
      ecosystem: 'php',
    })
    expect(snapshot.packages.find((p) => p.name === 'guzzlehttp/guzzle')).toMatchObject({
      current_version: '7.5.0',
      latest_version: '7.8.1',
      update_type: 'minor',
      is_direct: true,
      is_dev: false,
    })
    expect(snapshot.packages.find((p) => p.name === 'phpunit/phpunit')).toMatchObject({
      current_version: '10.5.1',
      latest_version: '10.5.5',
      update_type: 'patch',
      is_direct: true,
      is_dev: true,
    })
    expect(snapshot.packages.find((p) => p.name === 'sebastian/diff')).toMatchObject({
      is_direct: false,
      is_dev: true,
    })
    expect(snapshot.vulnerabilities).toHaveLength(1)
    expect(snapshot.vulnerabilities[0]).toMatchObject({
      package_name: 'symfony/http-foundation',
      installed_version: '6.4.1',
      advisory_id: 'GHSA-php-0001',
      severity: 'critical',
      fixed_version: '6.4.2',
    })
  })

  it('falls back cleanly to composer.json when composer.lock is absent', async () => {
    const phpDir = path.join(rootDir, 'php-no-lock')
    fs.mkdirSync(phpDir, { recursive: true })
    fs.writeFileSync(
      path.join(phpDir, 'composer.json'),
      JSON.stringify({
        name: 'acme/php-lib',
        require: {
          php: '>=8.1',
          'monolog/monolog': '^3.5.0',
        },
        'require-dev': {
          'phpunit/phpunit': '~10.4.0',
        },
      }),
    )

    const target = createTarget(
      projectId,
      {
        name: 'PHP Lib',
        source_type: 'local',
        ecosystem: 'php',
        local_path: phpDir,
        schedule: 'manual',
      },
      [rootDir],
    )

    const { fetchImpl } = createEcosystemStubFetch({
      packagist: {
        'monolog/monolog': [{ version: '3.6.0' }],
        'phpunit/phpunit': [{ version: '10.5.0' }],
      },
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBeNull()
    expect(scan.direct_packages).toBe(2)
    expect(scan.total_packages).toBe(2)
    expect(scan.outdated_minor).toBe(2)
  })
})
