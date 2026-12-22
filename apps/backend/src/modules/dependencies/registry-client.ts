import { logger } from '../../utils/logger.js'
import type { DependencyEcosystem } from './dependencies.schemas.js'
import { isPrerelease, parseSemver, pickLatestVersion } from './semver.js'

const REQUEST_TIMEOUT_MS = 10_000
const DEFAULT_CONCURRENCY = 6

export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let nextIndex = 0

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const idx = nextIndex++
      results[idx] = await worker(items[idx])
    }
  })

  await Promise.all(runners)
  return results
}

interface NpmRegistryMetadata {
  'dist-tags'?: { latest?: string }
  versions?: Record<string, unknown>
}

export async function fetchNpmLatestVersion(
  packageName: string,
  currentVersion: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const encodedName = encodeURIComponent(packageName)
  const url = `https://registry.npmjs.org/${encodedName}`

  try {
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (!res.ok) {
      if (res.status !== 404) {
        logger.warn(`npm registry returned ${res.status} for ${packageName}`)
      }
      return null
    }

    const data = (await res.json()) as NpmRegistryMetadata
    const versions = data.versions ? Object.keys(data.versions) : []
    return pickLatestVersion(currentVersion, data['dist-tags']?.latest, versions)
  } catch (err) {
    logger.warn(
      `Failed to fetch npm registry metadata for ${packageName}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    )
    return null
  }
}

const GO_MODULE_PATH_REGEX = /^[A-Za-z0-9._~/-]+$/
const PACKAGIST_PACKAGE_NAME_REGEX =
  /^[a-z0-9](?:[a-z0-9_.-]*[a-z0-9])?\/[a-z0-9](?:[a-z0-9_.-]*[a-z0-9])?$/

export function isValidGoModulePath(modulePath: string): boolean {
  if (!modulePath || !GO_MODULE_PATH_REGEX.test(modulePath)) return false
  if (modulePath.startsWith('/') || modulePath.endsWith('/')) return false
  const segments = modulePath.split('/')
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) return false
  return true
}

export function isValidPackagistPackageName(packageName: string): boolean {
  const normalized = packageName.toLowerCase()
  if (!PACKAGIST_PACKAGE_NAME_REGEX.test(normalized)) return false
  const segments = normalized.split('/')
  if (segments.length !== 2) return false
  if (segments.some((seg) => seg === '.' || seg === '..' || seg.includes('..'))) return false
  return true
}

export function encodeGoModulePath(modulePath: string): string {
  return modulePath.replace(/[A-Z]/g, (ch) => `!${ch.toLowerCase()}`)
}

export async function fetchGoLatestVersion(
  modulePath: string,
  currentVersion: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  if (!isValidGoModulePath(modulePath)) {
    logger.warn('Skipping Go proxy lookup for invalid module path')
    return null
  }
  const encoded = encodeGoModulePath(modulePath)
  const latestUrl = `https://proxy.golang.org/${encoded}/@latest`

  try {
    const res = await fetchImpl(latestUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (res.ok) {
      const data = (await res.json()) as { Version?: string }
      if (data.Version) {
        const parsed = parseSemver(data.Version)
        if (parsed && (isPrerelease(currentVersion) || parsed.prerelease.length === 0)) {
          return parsed.raw
        }
      }
    } else if (res.status !== 404) {
      logger.warn(`Go proxy @latest returned ${res.status} for ${modulePath}`)
    }

    const listRes = await fetchImpl(`https://proxy.golang.org/${encoded}/@v/list`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!listRes.ok) return null
    const text = await listRes.text()
    const versions = text
      .split(/\r?\n/)
      .map((v) => v.trim())
      .filter(Boolean)
    return pickLatestVersion(currentVersion, undefined, versions)
  } catch (err) {
    logger.warn(
      `Failed to fetch Go proxy metadata for ${modulePath}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    )
    return null
  }
}

export async function fetchPackagistLatestVersion(
  packageName: string,
  currentVersion: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const normalizedName = packageName.trim().toLowerCase()
  if (!isValidPackagistPackageName(normalizedName)) {
    logger.warn('Skipping Packagist lookup for invalid package name')
    return null
  }
  const url = `https://repo.packagist.org/p2/${normalizedName}.json`

  try {
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (!res.ok) {
      if (res.status !== 404) {
        logger.warn(`Packagist returned ${res.status} for ${normalizedName}`)
      }
      return null
    }

    const data = (await res.json()) as {
      packages?: Record<string, Array<{ version?: string }>>
    }
    const entries = data.packages?.[normalizedName] ?? []
    const versions = entries
      .map((entry) => entry.version)
      .filter((v): v is string => typeof v === 'string' && v.length > 0)
    return pickLatestVersion(currentVersion, undefined, versions)
  } catch (err) {
    logger.warn(
      `Failed to fetch Packagist metadata for ${packageName}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    )
    return null
  }
}

export async function fetchLatestVersionsForPackages(
  packages: Array<{ name: string; currentVersion: string }>,
  fetchImpl: typeof fetch = fetch,
  ecosystem: DependencyEcosystem = 'node',
): Promise<Map<string, string | null>> {
  const map = new Map<string, string | null>()
  if (packages.length === 0) return map

  const entries = await mapWithConcurrency(packages, DEFAULT_CONCURRENCY, async (pkg) => {
    let latest: string | null
    if (ecosystem === 'go') {
      latest = await fetchGoLatestVersion(pkg.name, pkg.currentVersion, fetchImpl)
    } else if (ecosystem === 'php') {
      latest = await fetchPackagistLatestVersion(pkg.name, pkg.currentVersion, fetchImpl)
    } else {
      latest = await fetchNpmLatestVersion(pkg.name, pkg.currentVersion, fetchImpl)
    }
    return { key: `${pkg.name}@${pkg.currentVersion}`, latest }
  })

  for (const entry of entries) {
    map.set(entry.key, entry.latest)
  }
  return map
}
