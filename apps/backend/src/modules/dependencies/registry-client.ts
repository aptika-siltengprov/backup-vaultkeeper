import { logger } from '../../utils/logger.js'
import { pickLatestVersion } from './semver.js'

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

export async function fetchLatestVersionsForPackages(
  packages: Array<{ name: string; currentVersion: string }>,
  fetchImpl: typeof fetch = fetch,
): Promise<Map<string, string | null>> {
  const map = new Map<string, string | null>()
  if (packages.length === 0) return map

  const entries = await mapWithConcurrency(packages, DEFAULT_CONCURRENCY, async (pkg) => {
    const latest = await fetchNpmLatestVersion(pkg.name, pkg.currentVersion, fetchImpl)
    return { key: `${pkg.name}@${pkg.currentVersion}`, latest }
  })

  for (const entry of entries) {
    map.set(entry.key, entry.latest)
  }
  return map
}
