import { normalizeVersionSpec } from './semver.js'

export interface ParsedDirectDep {
  name: string
  spec: string
  isDev: boolean
}

export interface ParsedLockedPackage {
  name: string
  version: string
  isDev: boolean
}

export interface MergedNodeDependency {
  name: string
  currentVersion: string
  isDirect: boolean
  isDev: boolean
}

export function parsePackageJson(content: string): ParsedDirectDep[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch (err) {
    throw new Error(
      `Invalid package.json: ${err instanceof Error ? err.message : 'failed to parse JSON'}`,
      { cause: err },
    )
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid package.json: expected a JSON object')
  }

  const record = parsed as Record<string, unknown>
  const deps = new Map<string, ParsedDirectDep>()

  const addSection = (section: unknown, isDev: boolean) => {
    if (!section || typeof section !== 'object') return
    for (const [name, spec] of Object.entries(section as Record<string, unknown>)) {
      if (typeof spec !== 'string') continue
      // Prefer runtime dependency classification if present in both sections
      if (deps.has(name) && isDev) continue
      deps.set(name, { name, spec, isDev })
    }
  }

  addSection(record.dependencies, false)
  addSection(record.devDependencies, true)

  return Array.from(deps.values())
}

function extractNameFromPackageLockPath(pkgPath: string): string | null {
  const marker = 'node_modules/'
  const idx = pkgPath.lastIndexOf(marker)
  if (idx === -1) return null
  const name = pkgPath.slice(idx + marker.length)
  return name || null
}

export function parsePackageLockJson(content: string): ParsedLockedPackage[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('Invalid package-lock.json: failed to parse JSON')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid package-lock.json: expected a JSON object')
  }

  const root = parsed as {
    packages?: Record<string, { version?: string; dev?: boolean; link?: boolean }>
    dependencies?: Record<
      string,
      { version?: string; dev?: boolean; dependencies?: Record<string, unknown> }
    >
  }

  const results: ParsedLockedPackage[] = []

  // lockfileVersion 2 and 3
  if (root.packages && typeof root.packages === 'object') {
    for (const [pkgPath, entry] of Object.entries(root.packages)) {
      if (!pkgPath || !entry || entry.link) continue
      if (typeof entry.version !== 'string' || !entry.version) continue
      const name = extractNameFromPackageLockPath(pkgPath)
      if (!name) continue
      results.push({
        name,
        version: entry.version,
        isDev: Boolean(entry.dev),
      })
    }
    return results
  }

  // lockfileVersion 1 fallback
  const walkDeps = (deps: Record<string, unknown> | undefined) => {
    if (!deps || typeof deps !== 'object') return
    for (const [name, raw] of Object.entries(deps)) {
      if (!raw || typeof raw !== 'object') continue
      const entry = raw as {
        version?: string
        dev?: boolean
        dependencies?: Record<string, unknown>
      }
      if (typeof entry.version === 'string' && entry.version) {
        results.push({
          name,
          version: entry.version,
          isDev: Boolean(entry.dev),
        })
      }
      walkDeps(entry.dependencies)
    }
  }
  walkDeps(root.dependencies)

  return results
}

function parsePnpmPackageKey(rawKey: string): { name: string; version: string } | null {
  let key = rawKey.trim()
  if ((key.startsWith("'") && key.endsWith("'")) || (key.startsWith('"') && key.endsWith('"'))) {
    key = key.slice(1, -1)
  }
  if (key.startsWith('/')) {
    key = key.slice(1)
  }
  // Strip peer dependency suffix e.g. "(react@19.0.0)"
  const peerIdx = key.indexOf('(')
  if (peerIdx !== -1) {
    key = key.slice(0, peerIdx)
  }

  // Find '@' separating package name and version (skipping leading '@' for scoped packages)
  const searchStart = key.startsWith('@') ? 1 : 0
  const sepIdx = key.indexOf('@', searchStart)
  if (sepIdx === -1) return null

  const name = key.slice(0, sepIdx)
  const version = key.slice(sepIdx + 1)
  if (!name || !version) return null
  return { name, version }
}

export function parsePnpmLockYaml(content: string): ParsedLockedPackage[] {
  const lines = content.split(/\r?\n/)
  const results: ParsedLockedPackage[] = []
  let inPackagesSection = false
  let currentEntry: { name: string; version: string; isDev: boolean } | null = null

  const flushEntry = () => {
    if (currentEntry) {
      results.push(currentEntry)
      currentEntry = null
    }
  }

  for (const line of lines) {
    if (!inPackagesSection) {
      if (/^packages:\s*$/.test(line)) {
        inPackagesSection = true
      }
      continue
    }

    // End of packages section when a new top-level key appears
    if (line.length > 0 && !line.startsWith(' ') && !line.startsWith('#')) {
      flushEntry()
      break
    }

    // Entry key indented by exactly 2 spaces (pnpm v6/v9)
    const keyMatch = /^ {2}([^ ].*?):\s*$/.exec(line)
    if (keyMatch) {
      flushEntry()
      const parsed = parsePnpmPackageKey(keyMatch[1])
      if (parsed) {
        currentEntry = { ...parsed, isDev: false }
      }
      continue
    }

    if (currentEntry && /^\s+dev:\s*true\s*$/.test(line)) {
      currentEntry.isDev = true
    }
  }
  flushEntry()

  return results
}

function extractYarnPackageName(header: string): string | null {
  const firstEntry = header
    .split(',')[0]
    .trim()
    .replace(/^["']|["']$/g, '')
  if (!firstEntry) return null

  const searchStart = firstEntry.startsWith('@') ? 1 : 0
  const atIdx = firstEntry.indexOf('@', searchStart)
  if (atIdx === -1) return null
  return firstEntry.slice(0, atIdx) || null
}

export function parseYarnLock(content: string): ParsedLockedPackage[] {
  const lines = content.split(/\r?\n/)
  const results: ParsedLockedPackage[] = []
  let currentName: string | null = null
  let currentVersion: string | null = null

  const flush = () => {
    if (currentName && currentVersion) {
      results.push({ name: currentName, version: currentVersion, isDev: false })
    }
    currentName = null
    currentVersion = null
  }

  for (const line of lines) {
    if (!line.trim() || line.trimStart().startsWith('#')) {
      continue
    }

    // New top-level entry block
    if (!line.startsWith(' ') && line.endsWith(':')) {
      flush()
      const header = line.slice(0, -1).trim()
      if (header === '__metadata') {
        continue
      }
      currentName = extractYarnPackageName(header)
      continue
    }

    if (currentName && !currentVersion) {
      // Yarn v1: `  version "1.6.8"` | Yarn v2+: `  version: 1.6.8`
      const versionMatch = /^\s+version[:\s]+["']?([^"'\s]+)["']?\s*$/.exec(line)
      if (versionMatch) {
        currentVersion = versionMatch[1]
      }
    }
  }
  flush()

  return results
}

export function mergeNodeDependencies(
  directDeps: ParsedDirectDep[],
  lockedPackages: ParsedLockedPackage[] | null,
): MergedNodeDependency[] {
  const directByName = new Map(directDeps.map((dep) => [dep.name, dep]))
  const merged = new Map<string, MergedNodeDependency>()

  const upsert = (dep: MergedNodeDependency) => {
    const key = `${dep.name}@${dep.currentVersion}`
    const existing = merged.get(key)
    if (!existing) {
      merged.set(key, dep)
      return
    }
    // Prefer direct over transitive, runtime over dev
    merged.set(key, {
      name: dep.name,
      currentVersion: dep.currentVersion,
      isDirect: existing.isDirect || dep.isDirect,
      isDev: existing.isDev && dep.isDev,
    })
  }

  if (lockedPackages && lockedPackages.length > 0) {
    const seenDirect = new Set<string>()
    for (const pkg of lockedPackages) {
      const direct = directByName.get(pkg.name)
      if (direct) {
        seenDirect.add(pkg.name)
        upsert({
          name: pkg.name,
          currentVersion: pkg.version,
          isDirect: true,
          isDev: direct.isDev,
        })
      } else {
        upsert({
          name: pkg.name,
          currentVersion: pkg.version,
          isDirect: false,
          isDev: pkg.isDev,
        })
      }
    }

    // Include any direct deps missing from the lockfile using normalized spec fallback
    for (const dep of directDeps) {
      if (seenDirect.has(dep.name)) continue
      const normalized = normalizeVersionSpec(dep.spec)
      if (!normalized) continue
      upsert({
        name: dep.name,
        currentVersion: normalized,
        isDirect: true,
        isDev: dep.isDev,
      })
    }

    return Array.from(merged.values())
  }

  // package.json-only fallback
  for (const dep of directDeps) {
    const normalized = normalizeVersionSpec(dep.spec)
    if (!normalized) continue
    upsert({
      name: dep.name,
      currentVersion: normalized,
      isDirect: true,
      isDev: dep.isDev,
    })
  }

  return Array.from(merged.values())
}
