import { logger } from '../../utils/logger.js'
import type { DependencyEcosystem } from './dependencies.schemas.js'
import { isPrerelease, parseSemver, pickLatestVersion } from './semver.js'

const REQUEST_TIMEOUT_MS = 10_000
export const DEFAULT_REGISTRY_CONCURRENCY = 3
export const MAX_REGISTRY_RESPONSE_BYTES = 10 * 1024 * 1024

export async function readResponseTextWithLimit(
  res: Response,
  maxBytes: number,
  label: string,
): Promise<string> {
  const contentLengthHeader = res.headers.get('content-length')
  if (contentLengthHeader !== null) {
    const declaredLength = Number(contentLengthHeader)
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      await res.body?.cancel().catch(() => undefined)
      throw new Error(`${label} exceeds maximum allowed size (${maxBytes} bytes)`)
    }
  }

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let totalBytes = 0

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (!value) continue
        totalBytes += value.byteLength
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => undefined)
          throw new Error(`${label} exceeds maximum allowed size (${maxBytes} bytes)`)
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }

    return Buffer.concat(chunks, totalBytes).toString('utf8')
  }

  const text = await res.text()
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    throw new Error(`${label} exceeds maximum allowed size (${maxBytes} bytes)`)
  }
  return text
}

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

interface RegistryLookupResult {
  version: string | null
  transientError: boolean
}

export function isTransientHttpStatus(status: number): boolean {
  return status === 429 || status >= 500
}

async function fetchNpmLatestVersionResult(
  packageName: string,
  currentVersion: string,
  fetchImpl: typeof fetch,
): Promise<RegistryLookupResult> {
  const encodedName = encodeURIComponent(packageName)
  const url = `https://registry.npmjs.org/${encodedName}`

  try {
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/vnd.npm.install-v1+json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (!res.ok) {
      if (res.status !== 404) {
        logger.warn(`npm registry returned ${res.status} for ${packageName}`)
      }
      return { version: null, transientError: isTransientHttpStatus(res.status) }
    }

    const rawText = await readResponseTextWithLimit(
      res,
      MAX_REGISTRY_RESPONSE_BYTES,
      `npm registry response for ${packageName}`,
    )
    const data = JSON.parse(rawText) as NpmRegistryMetadata
    const versions = data.versions ? Object.keys(data.versions) : []
    return {
      version: pickLatestVersion(currentVersion, data['dist-tags']?.latest, versions),
      transientError: false,
    }
  } catch (err) {
    logger.warn(
      `Failed to fetch npm registry metadata for ${packageName}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    )
    return { version: null, transientError: true }
  }
}

export async function fetchNpmLatestVersion(
  packageName: string,
  currentVersion: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const result = await fetchNpmLatestVersionResult(packageName, currentVersion, fetchImpl)
  return result.version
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

async function fetchGoLatestVersionResult(
  modulePath: string,
  currentVersion: string,
  fetchImpl: typeof fetch,
): Promise<RegistryLookupResult> {
  if (!isValidGoModulePath(modulePath)) {
    logger.warn('Skipping Go proxy lookup for invalid module path')
    return { version: null, transientError: false }
  }
  const encoded = encodeGoModulePath(modulePath)
  const latestUrl = `https://proxy.golang.org/${encoded}/@latest`
  let latestTransient = false

  try {
    const res = await fetchImpl(latestUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (res.ok) {
      const rawLatest = await readResponseTextWithLimit(
        res,
        MAX_REGISTRY_RESPONSE_BYTES,
        `Go proxy @latest response for ${modulePath}`,
      )
      const data = JSON.parse(rawLatest) as { Version?: string }
      if (data.Version) {
        const parsed = parseSemver(data.Version)
        if (parsed && (isPrerelease(currentVersion) || parsed.prerelease.length === 0)) {
          return { version: parsed.raw, transientError: false }
        }
      }
    } else if (res.status !== 404) {
      logger.warn(`Go proxy @latest returned ${res.status} for ${modulePath}`)
      latestTransient = isTransientHttpStatus(res.status)
    }

    const listRes = await fetchImpl(`https://proxy.golang.org/${encoded}/@v/list`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!listRes.ok) {
      return {
        version: null,
        transientError: latestTransient || isTransientHttpStatus(listRes.status),
      }
    }
    const text = await readResponseTextWithLimit(
      listRes,
      MAX_REGISTRY_RESPONSE_BYTES,
      `Go proxy @v/list response for ${modulePath}`,
    )
    const versions = text
      .split(/\r?\n/)
      .map((v) => v.trim())
      .filter(Boolean)
    return {
      version: pickLatestVersion(currentVersion, undefined, versions),
      transientError: false,
    }
  } catch (err) {
    logger.warn(
      `Failed to fetch Go proxy metadata for ${modulePath}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    )
    return { version: null, transientError: true }
  }
}

export async function fetchGoLatestVersion(
  modulePath: string,
  currentVersion: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const result = await fetchGoLatestVersionResult(modulePath, currentVersion, fetchImpl)
  return result.version
}

async function fetchPackagistLatestVersionResult(
  packageName: string,
  currentVersion: string,
  fetchImpl: typeof fetch,
): Promise<RegistryLookupResult> {
  const normalizedName = packageName.trim().toLowerCase()
  if (!isValidPackagistPackageName(normalizedName)) {
    logger.warn('Skipping Packagist lookup for invalid package name')
    return { version: null, transientError: false }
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
      return { version: null, transientError: isTransientHttpStatus(res.status) }
    }

    const rawText = await readResponseTextWithLimit(
      res,
      MAX_REGISTRY_RESPONSE_BYTES,
      `Packagist response for ${normalizedName}`,
    )
    const data = JSON.parse(rawText) as {
      packages?: Record<string, Array<{ version?: string }>>
    }
    const entries = data.packages?.[normalizedName] ?? []
    const versions = entries
      .map((entry) => entry.version)
      .filter((v): v is string => typeof v === 'string' && v.length > 0)
    return {
      version: pickLatestVersion(currentVersion, undefined, versions),
      transientError: false,
    }
  } catch (err) {
    logger.warn(
      `Failed to fetch Packagist metadata for ${packageName}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    )
    return { version: null, transientError: true }
  }
}

export async function fetchPackagistLatestVersion(
  packageName: string,
  currentVersion: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const result = await fetchPackagistLatestVersionResult(packageName, currentVersion, fetchImpl)
  return result.version
}

export async function fetchLatestVersionsForPackages(
  packages: Array<{ name: string; currentVersion: string }>,
  fetchImpl: typeof fetch = fetch,
  ecosystem: DependencyEcosystem = 'node',
): Promise<Map<string, string | null>> {
  const map = new Map<string, string | null>()
  if (packages.length === 0) return map

  const entries = await mapWithConcurrency(packages, DEFAULT_REGISTRY_CONCURRENCY, async (pkg) => {
    let result: RegistryLookupResult
    if (ecosystem === 'go') {
      result = await fetchGoLatestVersionResult(pkg.name, pkg.currentVersion, fetchImpl)
    } else if (ecosystem === 'php') {
      result = await fetchPackagistLatestVersionResult(pkg.name, pkg.currentVersion, fetchImpl)
    } else {
      result = await fetchNpmLatestVersionResult(pkg.name, pkg.currentVersion, fetchImpl)
    }
    return {
      key: `${pkg.name}@${pkg.currentVersion}`,
      latest: result.version,
      transientError: result.transientError,
    }
  })

  const transientFailures = entries.filter((entry) => entry.transientError).length
  if (transientFailures / packages.length >= 0.5) {
    throw new Error(
      `Registry outage: ${transientFailures}/${packages.length} direct-package lookups failed transiently`,
    )
  }

  for (const entry of entries) {
    map.set(entry.key, entry.latest)
  }
  return map
}
