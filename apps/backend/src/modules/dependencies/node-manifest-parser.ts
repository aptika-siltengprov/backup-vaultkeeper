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
  isTopLevel?: boolean
  aliasName?: string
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
  } catch {
    throw new Error('Invalid package.json: failed to parse JSON')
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
    packages?: Record<string, { name?: string; version?: string; dev?: boolean; link?: boolean }>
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
      const pathName = extractNameFromPackageLockPath(pkgPath)
      if (!pathName) continue
      const isTopLevel = pkgPath === `node_modules/${pathName}`
      const realName =
        typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : pathName
      results.push({
        name: realName,
        version: entry.version,
        isDev: Boolean(entry.dev),
        isTopLevel,
        ...(realName !== pathName ? { aliasName: pathName } : {}),
      })
    }
    return results
  }

  // lockfileVersion 1 fallback
  const walkDeps = (deps: Record<string, unknown> | undefined, isTopLevel: boolean) => {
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
          isTopLevel,
        })
      }
      walkDeps(entry.dependencies, false)
    }
  }
  walkDeps(root.dependencies, true)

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

  // pnpm v6/v9 format: `name@version` or `@scope/name@version`
  const searchStart = key.startsWith('@') ? 1 : 0
  const sepIdx = key.indexOf('@', searchStart)
  if (sepIdx !== -1) {
    // Handle pnpm v5 key with `_peer@ver` suffix where `/` separates name and version
    const slashBeforeAt = key.indexOf('/', searchStart)
    const isV5WithPeer =
      slashBeforeAt !== -1 &&
      key.slice(0, sepIdx).includes('_') &&
      (key.startsWith('@') ? key.indexOf('/', slashBeforeAt + 1) !== -1 : true)

    if (!isV5WithPeer) {
      const name = key.slice(0, sepIdx)
      const version = key.slice(sepIdx + 1)
      if (!name || !version) return null
      return { name, version }
    }
  }

  // pnpm v5 format: `name/version` or `@scope/name/version` (optional `_peer` suffix on version)
  const lastSlash = key.lastIndexOf('/')
  if (lastSlash === -1) return null
  if (key.startsWith('@') && lastSlash === key.indexOf('/')) return null

  const name = key.slice(0, lastSlash)
  let version = key.slice(lastSlash + 1)
  const underscoreIdx = version.indexOf('_')
  if (underscoreIdx !== -1) {
    version = version.slice(0, underscoreIdx)
  }
  if (!name || !version) return null
  return { name, version }
}

function unquoteYamlKey(raw: string): string {
  const trimmed = raw.trim()
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function parsePnpmImporterScopes(lines: string[]): {
  runtimeKeys: Set<string>
  devKeys: Set<string>
} {
  const runtimeKeys = new Set<string>()
  const devKeys = new Set<string>()

  let inImporters = false
  let currentSection: 'dependencies' | 'devDependencies' | 'optionalDependencies' | null = null
  let currentDepName: string | null = null

  for (const line of lines) {
    if (!inImporters) {
      if (/^importers:\s*$/.test(line)) {
        inImporters = true
      }
      continue
    }

    if (line.length > 0 && !line.startsWith(' ') && !line.startsWith('#')) {
      break
    }

    // Importer key at 2 spaces (e.g. `  .:` or `  apps/web:`)
    if (/^ {2}[^ ].*:\s*$/.test(line)) {
      currentSection = null
      currentDepName = null
      continue
    }

    // Dependency section at 4 spaces
    const sectionMatch = /^ {4}(dependencies|devDependencies|optionalDependencies):\s*$/.exec(line)
    if (sectionMatch) {
      currentSection = sectionMatch[1] as
        'dependencies' | 'devDependencies' | 'optionalDependencies'
      currentDepName = null
      continue
    }
    if (/^ {4}[^ ].*:\s*$/.test(line)) {
      currentSection = null
      currentDepName = null
      continue
    }

    if (!currentSection) continue

    // Dependency name at 6 spaces
    const depMatch = /^ {6}([^ ].*?):\s*$/.exec(line)
    if (depMatch) {
      currentDepName = unquoteYamlKey(depMatch[1])
      continue
    }

    if (currentDepName) {
      const versionMatch = /^ {8}version:\s*(.+?)\s*$/.exec(line)
      if (versionMatch) {
        let rawVersion = unquoteYamlKey(versionMatch[1])
        const peerIdx = rawVersion.indexOf('(')
        if (peerIdx !== -1) {
          rawVersion = rawVersion.slice(0, peerIdx)
        }
        const key = `${currentDepName}@${rawVersion}`
        if (currentSection === 'devDependencies') {
          devKeys.add(key)
        } else {
          runtimeKeys.add(key)
        }
        currentDepName = null
      }
    }
  }

  return { runtimeKeys, devKeys }
}

function parsePnpmPackagesFromDocument(lines: string[]): ParsedLockedPackage[] {
  const { runtimeKeys, devKeys } = parsePnpmImporterScopes(lines)
  const results: ParsedLockedPackage[] = []
  let inPackagesSection = false
  let currentEntry: {
    name: string
    version: string
    isDev: boolean
    hasExplicitDev: boolean
  } | null = null

  const flushEntry = () => {
    if (currentEntry) {
      const key = `${currentEntry.name}@${currentEntry.version}`
      const isDev = currentEntry.hasExplicitDev
        ? currentEntry.isDev
        : devKeys.has(key) && !runtimeKeys.has(key)
      results.push({
        name: currentEntry.name,
        version: currentEntry.version,
        isDev,
      })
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
      inPackagesSection = false
      continue
    }

    // Entry key indented by exactly 2 spaces (pnpm v5/v6/v9/v12)
    const keyMatch = /^ {2}([^ ].*?):\s*$/.exec(line)
    if (keyMatch) {
      flushEntry()
      const parsed = parsePnpmPackageKey(keyMatch[1])
      if (parsed) {
        currentEntry = { ...parsed, isDev: false, hasExplicitDev: false }
      }
      continue
    }

    if (currentEntry) {
      const devMatch = /^\s+dev:\s*(true|false)\s*$/.exec(line)
      if (devMatch) {
        currentEntry.isDev = devMatch[1] === 'true'
        currentEntry.hasExplicitDev = true
      }
    }
  }
  flushEntry()

  return results
}

export function parsePnpmLockYaml(content: string): ParsedLockedPackage[] {
  const documents = content.split(/^---\s*$/m)
  const results: ParsedLockedPackage[] = []

  for (const doc of documents) {
    const lines = doc.split(/\r?\n/).filter((line) => !/^\.\.\.\s*$/.test(line))
    if (lines.every((l) => !l.trim() || l.trimStart().startsWith('#'))) {
      continue
    }
    // Skip package-manager-only documents (e.g. pnpm v10+/v12 multi-doc lockfiles)
    const hasPackageManagerDeps = lines.some((l) => /^packageManagerDependencies:\s*$/.test(l))
    if (hasPackageManagerDeps) {
      continue
    }
    results.push(...parsePnpmPackagesFromDocument(lines))
  }

  return results
}

function extractYarnPackageInfo(header: string): { name: string; aliasName?: string } | null {
  const firstEntry = header
    .split(',')[0]
    .trim()
    .replace(/^["']|["']$/g, '')
  if (!firstEntry) return null

  const searchStart = firstEntry.startsWith('@') ? 1 : 0
  const atIdx = firstEntry.indexOf('@', searchStart)
  if (atIdx === -1) return null

  const declaredName = firstEntry.slice(0, atIdx)
  const spec = firstEntry.slice(atIdx + 1)
  if (!declaredName) return null

  // Skip Yarn Berry local workspace entries
  if (spec.startsWith('workspace:')) {
    return null
  }

  // Handle Yarn Berry @npm: selectors (both range form and alias form)
  if (spec.startsWith('npm:')) {
    const npmTarget = spec.slice('npm:'.length)
    const targetSearchStart = npmTarget.startsWith('@') ? 1 : 0
    const targetAtIdx = npmTarget.indexOf('@', targetSearchStart)
    if (targetAtIdx !== -1) {
      const realName = npmTarget.slice(0, targetAtIdx)
      if (realName) {
        return {
          name: realName,
          ...(realName !== declaredName ? { aliasName: declaredName } : {}),
        }
      }
    }
  }

  return { name: declaredName }
}

export function parseYarnLock(content: string): ParsedLockedPackage[] {
  const lines = content.split(/\r?\n/)
  const results: ParsedLockedPackage[] = []
  let currentName: string | null = null
  let currentAliasName: string | undefined
  let currentVersion: string | null = null

  const flush = () => {
    if (currentName && currentVersion && currentVersion !== '0.0.0-use.local') {
      results.push({
        name: currentName,
        version: currentVersion,
        isDev: false,
        ...(currentAliasName ? { aliasName: currentAliasName } : {}),
      })
    }
    currentName = null
    currentAliasName = undefined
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
      const info = extractYarnPackageInfo(header)
      if (info) {
        currentName = info.name
        currentAliasName = info.aliasName
      }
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
      const lookupName = pkg.aliasName ?? pkg.name
      const isTopLevel = pkg.isTopLevel !== false
      const direct = isTopLevel
        ? (directByName.get(lookupName) ?? directByName.get(pkg.name))
        : undefined
      if (direct) {
        seenDirect.add(direct.name)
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
