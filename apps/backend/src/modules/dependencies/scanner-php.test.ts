import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { db } from '../../db.js'
import { getTargetSnapshot } from './dependency-targets.store.js'
import { createTarget } from './dependency-targets.write.js'
import { runDependencyScan } from './scanner.service.js'
import { parseComposerLock } from './php-manifest-parser.js'

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function createPhpStubFetch(options: {
  packagist?: Record<string, Array<{ version: string }>>
  osvBatch?: Record<string, string[]>
  osvVulns?: Record<string, unknown>
}): { fetchImpl: typeof fetch; osvEcosystems: string[] } {
  const osvEcosystems: string[] = []

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url

    if (url.startsWith('https://repo.packagist.org/p2/')) {
      const pkgName = url.replace('https://repo.packagist.org/p2/', '').replace(/\.json$/, '')
      const versions = options.packagist?.[pkgName]
      if (!versions) return createJsonResponse({ error: 'Not found' }, 404)
      return createJsonResponse({ packages: { [pkgName.toLowerCase()]: versions } })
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

describe('PHP Dependency Scan execution (real SQLite + fixture dirs + stubbed fetch)', () => {
  let rootDir: string
  let projectId: number

  beforeEach(() => {
    db.prepare('DELETE FROM dependency_vulnerabilities').run()
    db.prepare('DELETE FROM dependency_packages').run()
    db.prepare('DELETE FROM dependency_scans').run()
    db.prepare('DELETE FROM dependency_targets').run()
    db.prepare('DELETE FROM projects').run()

    rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-php-fixtures-'))

    const now = new Date().toISOString()
    const info = db
      .prepare(
        `INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, created_at, updated_at)
         VALUES ('PHP Project', 'PHPPRJ', '🐘', '', 0, ?, ?)`,
      )
      .run(now, now)
    projectId = Number(info.lastInsertRowid)
  })

  afterEach(() => {
    fs.rmSync(rootDir, { recursive: true, force: true })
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

    const target = await createTarget(
      projectId,
      {
        name: 'PHP API',
        source_type: 'local',
        ecosystem: 'php',
        local_path: phpDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const { fetchImpl, osvEcosystems } = createPhpStubFetch({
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

  it('falls back cleanly to composer.json when composer.lock is absent and matches mixed-case names against lowercase Packagist keys', async () => {
    const phpDir = path.join(rootDir, 'php-no-lock')
    fs.mkdirSync(phpDir, { recursive: true })
    fs.writeFileSync(
      path.join(phpDir, 'composer.json'),
      JSON.stringify({
        name: 'acme/php-lib',
        require: {
          php: '>=8.1',
          'monolog/monolog': '^3.5.0',
          'Acme/MixedCase': '^1.0.0',
        },
        'require-dev': {
          'phpunit/phpunit': '~10.4.0',
        },
      }),
    )

    const target = await createTarget(
      projectId,
      {
        name: 'PHP Lib',
        source_type: 'local',
        ecosystem: 'php',
        local_path: phpDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const { fetchImpl } = createPhpStubFetch({
      packagist: {
        'monolog/monolog': [{ version: '3.6.0' }],
        'acme/mixedcase': [{ version: '1.2.0' }],
        'phpunit/phpunit': [{ version: '10.5.0' }],
      },
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    expect(scan.lockfile_type).toBeNull()
    expect(scan.direct_packages).toBe(3)
    expect(scan.total_packages).toBe(3)
    expect(scan.outdated_minor).toBe(3)

    const snapshot = getTargetSnapshot(target.id)
    expect(snapshot.packages.find((p) => p.name === 'acme/mixedcase')).toMatchObject({
      latest_version: '1.2.0',
      update_type: 'minor',
    })
  })

  it('normalizes mixed-case package names to lowercase across composer.json, composer.lock, and Packagist lookups without duplicates', async () => {
    const phpDir = path.join(rootDir, 'php-mixed-case')
    fs.mkdirSync(phpDir, { recursive: true })
    fs.writeFileSync(
      path.join(phpDir, 'composer.json'),
      JSON.stringify({
        name: 'acme/mixed-app',
        require: {
          'Vendor/Package': '^1.0.0',
        },
      }),
    )
    fs.writeFileSync(
      path.join(phpDir, 'composer.lock'),
      JSON.stringify({
        packages: [{ name: 'vendor/package', version: '1.0.5' }],
      }),
    )

    const target = await createTarget(
      projectId,
      {
        name: 'PHP Mixed Case',
        source_type: 'local',
        ecosystem: 'php',
        local_path: phpDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const requestedUrls: string[] = []
    const base = createPhpStubFetch({
      packagist: {
        'vendor/package': [{ version: '1.2.0' }],
      },
    })
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      requestedUrls.push(url)
      return base.fetchImpl(input, init)
    }

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    expect(scan.total_packages).toBe(1)
    expect(scan.direct_packages).toBe(1)
    expect(requestedUrls).toContain('https://repo.packagist.org/p2/vendor/package.json')
    expect(getTargetSnapshot(target.id).packages[0]).toMatchObject({
      name: 'vendor/package',
      current_version: '1.0.5',
      latest_version: '1.2.0',
      update_type: 'minor',
      is_direct: true,
    })
  })

  it('emits a sanitized generic error message for malformed JSON in parseComposerLock', () => {
    let caught: unknown
    try {
      parseComposerLock('{ "SECRET_SNIPPET": ')
    } catch (err) {
      caught = err
    }

    expect(caught).toBeInstanceOf(Error)
    const err = caught as Error & { cause?: unknown }
    expect(err.message).toBe('Invalid composer.lock: failed to parse JSON')
    expect(err.message).not.toContain('SECRET_SNIPPET')
    expect(err.cause).toBeUndefined()
  })
})
