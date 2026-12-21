import { normalizeVersionSpec } from './semver.js'

export interface ParsedPhpDirectDep {
  name: string
  spec: string
  isDev: boolean
}

export interface ParsedPhpLockedPackage {
  name: string
  version: string
  isDev: boolean
}

export interface MergedPhpDependency {
  name: string
  currentVersion: string
  isDirect: boolean
  isDev: boolean
}

const PLATFORM_PACKAGE_REGEX = /^(php(-.*)?|hhvm|ext-.*|lib-.*|composer(-.*)?)$/i

function isPlatformPackage(name: string): boolean {
  return PLATFORM_PACKAGE_REGEX.test(name.trim()) || !name.includes('/')
}

function stripVersionPrefix(version: string): string {
  return version.trim().replace(/^v/i, '')
}

export function parseComposerJson(content: string): ParsedPhpDirectDep[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch (err) {
    throw new Error(
      `Invalid composer.json: ${err instanceof Error ? err.message : 'failed to parse JSON'}`,
      { cause: err },
    )
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid composer.json: expected a JSON object')
  }

  const record = parsed as Record<string, unknown>
  const deps = new Map<string, ParsedPhpDirectDep>()

  const addSection = (section: unknown, isDev: boolean) => {
    if (!section || typeof section !== 'object') return
    for (const [name, spec] of Object.entries(section as Record<string, unknown>)) {
      if (typeof spec !== 'string') continue
      if (isPlatformPackage(name)) continue
      if (deps.has(name) && isDev) continue
      deps.set(name, { name, spec, isDev })
    }
  }

  addSection(record.require, false)
  addSection(record['require-dev'], true)

  return Array.from(deps.values())
}

export function parseComposerLock(content: string): ParsedPhpLockedPackage[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch (err) {
    throw new Error(
      `Invalid composer.lock: ${err instanceof Error ? err.message : 'failed to parse JSON'}`,
      { cause: err },
    )
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid composer.lock: expected a JSON object')
  }

  const root = parsed as {
    packages?: Array<{ name?: string; version?: string }>
    'packages-dev'?: Array<{ name?: string; version?: string }>
  }

  const results: ParsedPhpLockedPackage[] = []

  const addPackages = (list: unknown, isDev: boolean) => {
    if (!Array.isArray(list)) return
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue
      const pkg = entry as { name?: unknown; version?: unknown }
      if (typeof pkg.name !== 'string' || typeof pkg.version !== 'string') continue
      if (isPlatformPackage(pkg.name)) continue
      const version = stripVersionPrefix(pkg.version)
      if (!version) continue
      results.push({ name: pkg.name, version, isDev })
    }
  }

  addPackages(root.packages, false)
  addPackages(root['packages-dev'], true)

  return results
}

export function mergePhpDependencies(
  directDeps: ParsedPhpDirectDep[],
  lockedPackages: ParsedPhpLockedPackage[] | null,
): MergedPhpDependency[] {
  const directByName = new Map(directDeps.map((dep) => [dep.name, dep]))
  const merged = new Map<string, MergedPhpDependency>()

  const upsert = (dep: MergedPhpDependency) => {
    const key = `${dep.name}@${dep.currentVersion}`
    const existing = merged.get(key)
    if (!existing) {
      merged.set(key, dep)
      return
    }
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
