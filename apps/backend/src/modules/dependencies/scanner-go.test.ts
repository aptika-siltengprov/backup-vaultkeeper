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

function createTextResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/plain' },
  })
}

function createGoStubFetch(options: {
  goLatest?: Record<string, { Version: string }>
  goList?: Record<string, string[]>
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

describe('Go Dependency Scan execution (real SQLite + fixture dirs + stubbed fetch)', () => {
  let rootDir: string
  let projectId: number

  beforeEach(() => {
    db.prepare('DELETE FROM dependency_vulnerabilities').run()
    db.prepare('DELETE FROM dependency_packages').run()
    db.prepare('DELETE FROM dependency_scans').run()
    db.prepare('DELETE FROM dependency_targets').run()
    db.prepare('DELETE FROM projects').run()

    rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-go-fixtures-'))

    const now = new Date().toISOString()
    const info = db
      .prepare(
        `INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, created_at, updated_at)
         VALUES ('Go Project', 'GOPRJ', '🐹', '', 0, ?, ?)`,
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

    const target = await createTarget(
      projectId,
      {
        name: 'Go API',
        source_type: 'local',
        ecosystem: 'go',
        local_path: goDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const { fetchImpl, osvEcosystems } = createGoStubFetch({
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

    const target = await createTarget(
      projectId,
      {
        name: 'Go No Sum',
        source_type: 'local',
        ecosystem: 'go',
        local_path: goDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const { fetchImpl } = createGoStubFetch({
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

  it('handles single-line require (...), applies replace directives, treats go.mod as authoritative, and ignores superseded /go.mod-only go.sum lines', async () => {
    const goDir = path.join(rootDir, 'go-mvs')
    fs.mkdirSync(goDir, { recursive: true })
    fs.writeFileSync(
      path.join(goDir, 'go.mod'),
      `module example.com/mvs

go 1.22

require ( github.com/pkg/errors v0.9.1 )

require (
\tgithub.com/old/lib v1.0.0
\tgithub.com/local/mod v0.1.0
\tgolang.org/x/net v0.23.0 // indirect
)

replace github.com/old/lib v1.0.0 => github.com/new/lib v1.2.0

replace (
\tgithub.com/local/mod => ./vendor-local/mod
)
`,
    )
    fs.writeFileSync(
      path.join(goDir, 'go.sum'),
      `github.com/pkg/errors v0.9.1 h1:aaa=
golang.org/x/net v0.17.0/go.mod h1:superseded=
golang.org/x/net v0.17.0 h1:supersededzip=
golang.org/x/net v0.23.0 h1:current=
golang.org/x/text v0.14.0/go.mod h1:onlygomod=
`,
    )

    const target = await createTarget(
      projectId,
      {
        name: 'Go MVS',
        source_type: 'local',
        ecosystem: 'go',
        local_path: goDir,
        schedule: 'manual',
      },
      { allowedRoots: [rootDir] },
    )

    const { fetchImpl } = createGoStubFetch({
      goLatest: {
        'github.com/pkg/errors': { Version: 'v0.9.1' },
        'github.com/new/lib': { Version: 'v1.3.0' },
      },
      osvBatch: {
        'Go:golang.org/x/net@0.17.0': ['GO-2023-2102'],
      },
      osvVulns: {
        'GO-2023-2102': {
          id: 'GO-2023-2102',
          summary: 'Should not appear for superseded version',
          database_specific: { severity: 'HIGH' },
        },
      },
    })

    const scan = await runDependencyScan(target.id, 'manual', {
      allowedRoots: [rootDir],
      fetchImpl,
    })

    expect(scan.status).toBe('success')
    const snapshot = getTargetSnapshot(target.id)
    const names = snapshot.packages.map((p) => p.name)
    expect(names).not.toContain('(')
    expect(names).not.toContain('github.com/old/lib')
    expect(names).not.toContain('github.com/local/mod')
    expect(names).toContain('github.com/pkg/errors')
    expect(names).toContain('github.com/new/lib')

    // Superseded golang.org/x/net@0.17.0 must not be emitted or produce a CVE
    expect(
      snapshot.packages.filter((p) => p.name === 'golang.org/x/net').map((p) => p.current_version),
    ).toEqual(['0.23.0'])
    expect(snapshot.vulnerabilities).toHaveLength(0)

    expect(snapshot.packages.find((p) => p.name === 'github.com/pkg/errors')).toMatchObject({
      current_version: '0.9.1',
      is_direct: true,
    })
    expect(snapshot.packages.find((p) => p.name === 'github.com/new/lib')).toMatchObject({
      current_version: '1.2.0',
      latest_version: '1.3.0',
      update_type: 'minor',
      is_direct: true,
    })
  })
})
