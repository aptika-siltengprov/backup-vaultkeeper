import type { DependencyUpdateType } from './dependencies.schemas.js'

export interface ParsedSemver {
  major: number
  minor: number
  patch: number
  prerelease: Array<string | number>
  raw: string
}

const SEMVER_REGEX = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

export function parseSemver(input: string): ParsedSemver | null {
  const cleaned = input.trim().replace(/^v/i, '')
  const match = SEMVER_REGEX.exec(cleaned)
  if (!match) return null

  const prerelease = match[4]
    ? match[4].split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part))
    : []

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease,
    raw: cleaned,
  }
}

function normalizeSingleVersionSpec(raw: string): string | null {
  const trimmed = raw.trim()
  if (
    !trimmed ||
    trimmed === '*' ||
    trimmed.toLowerCase() === 'x' ||
    trimmed === 'latest' ||
    trimmed.startsWith('workspace:') ||
    trimmed.startsWith('file:') ||
    trimmed.startsWith('link:') ||
    trimmed.startsWith('git+') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('npm:')
  ) {
    return null
  }

  const stripped = trimmed.replace(/^[\^~>=<\sv]+/, '').split(/\s+/)[0]
  if (!stripped) return null
  if (parseSemver(stripped)) return stripped.replace(/^v/i, '')

  // Handle wildcard specs like "1.2.x", "1.x", "1.x.x", "1.2.*", "2.*"
  const wildcardParts = stripped.split('.')
  if (wildcardParts.length >= 2 && wildcardParts.length <= 3) {
    const concrete: string[] = []
    for (const part of wildcardParts) {
      if (part === '*' || part.toLowerCase() === 'x') break
      if (!/^\d+$/.test(part)) return null
      concrete.push(part)
    }
    if (concrete.length === 0) return null
    while (concrete.length < 3) concrete.push('0')
    return concrete.join('.')
  }

  // Handle partial specs like "4.18" -> "4.18.0" or "4" -> "4.0.0"
  if (/^\d+\.\d+$/.test(stripped)) return `${stripped}.0`
  if (/^\d+$/.test(stripped)) return `${stripped}.0.0`
  return null
}

/**
 * Normalizes a package.json or composer.json version specifier (e.g. "^4.18.2",
 * "~1.2.0", ">=3.0.0", "1.2.x", "^10.0 || ^11.0", "4.*|5.*") to a concrete
 * version string for fallback parsing when no lockfile exists.
 */
export function normalizeVersionSpec(spec: string): string | null {
  const branches = spec.split(/\|\|?/)
  for (const branch of branches) {
    const normalized = normalizeSingleVersionSpec(branch)
    if (normalized) return normalized
  }
  return null
}

function comparePrerelease(a: Array<string | number>, b: Array<string | number>): number {
  if (a.length === 0 && b.length === 0) return 0
  if (a.length === 0) return 1 // release > prerelease
  if (b.length === 0) return -1

  const len = Math.max(a.length, b.length)
  for (let i = 0; i < len; i++) {
    if (i >= a.length) return -1
    if (i >= b.length) return 1

    const pa = a[i]
    const pb = b[i]
    if (pa === pb) continue

    const aNum = typeof pa === 'number'
    const bNum = typeof pb === 'number'
    if (aNum && bNum) return pa < pb ? -1 : 1
    if (aNum && !bNum) return -1
    if (!aNum && bNum) return 1
    return String(pa) < String(pb) ? -1 : 1
  }
  return 0
}

export function compareSemver(a: ParsedSemver, b: ParsedSemver): number {
  if (a.major !== b.major) return a.major < b.major ? -1 : 1
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1
  return comparePrerelease(a.prerelease, b.prerelease)
}

export function isPrerelease(version: string): boolean {
  const parsed = parseSemver(version)
  return parsed !== null && parsed.prerelease.length > 0
}

/**
 * Classifies an update from currentVersion -> latestVersion.
 * Skips prerelease latest versions unless currentVersion is already a prerelease.
 */
export function classifyUpdate(
  currentVersion: string,
  latestVersion: string | null | undefined,
): DependencyUpdateType {
  if (!latestVersion) return 'none'

  const current = parseSemver(currentVersion)
  const latest = parseSemver(latestVersion)
  if (!current || !latest) return 'none'

  if (current.prerelease.length === 0 && latest.prerelease.length > 0) {
    return 'none'
  }

  if (compareSemver(latest, current) <= 0) {
    return 'none'
  }

  if (latest.major > current.major) return 'major'
  if (latest.minor > current.minor) return 'minor'
  return 'patch'
}

/**
 * Chooses the best latest version from an npm registry response.
 * Uses dist-tags.latest when eligible; otherwise scans versions for the highest
 * non-prerelease version (or prerelease if currentVersion is already a prerelease).
 */
export function pickLatestVersion(
  currentVersion: string,
  distTagLatest: string | undefined,
  allVersions: string[],
): string | null {
  const allowPrerelease = isPrerelease(currentVersion)

  if (distTagLatest) {
    const parsedTag = parseSemver(distTagLatest)
    if (parsedTag && (allowPrerelease || parsedTag.prerelease.length === 0)) {
      return parsedTag.raw
    }
  }

  let best: ParsedSemver | null = null
  for (const version of allVersions) {
    const parsed = parseSemver(version)
    if (!parsed) continue
    if (!allowPrerelease && parsed.prerelease.length > 0) continue
    if (!best || compareSemver(parsed, best) > 0) {
      best = parsed
    }
  }

  return best ? best.raw : null
}
