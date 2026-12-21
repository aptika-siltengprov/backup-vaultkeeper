import { logger } from '../../utils/logger.js'
import type { DependencySeverity } from './dependencies.schemas.js'
import type { VulnerabilityInsertInput } from './dependency-scans.store.js'
import { mapWithConcurrency } from './registry-client.js'

const OSV_BATCH_URL = 'https://api.osv.dev/v1/querybatch'
const OSV_VULN_URL = 'https://api.osv.dev/v1/vulns/'
const BATCH_CHUNK_SIZE = 500
const DETAIL_CONCURRENCY = 6
const REQUEST_TIMEOUT_MS = 15_000

interface OsvBatchResponse {
  results?: Array<{ vulns?: Array<{ id?: string }> }>
}

interface OsvVulnDetail {
  id: string
  aliases?: string[]
  summary?: string
  details?: string
  database_specific?: { severity?: string }
  affected?: Array<{
    package?: { name?: string; ecosystem?: string }
    ranges?: Array<{
      events?: Array<{ introduced?: string; fixed?: string }>
    }>
  }>
  references?: Array<{ type?: string; url?: string }>
}

function normalizeSeverity(raw: string | undefined): DependencySeverity {
  switch (raw?.toUpperCase()) {
    case 'CRITICAL':
      return 'critical'
    case 'HIGH':
      return 'high'
    case 'MODERATE':
    case 'MEDIUM':
      return 'medium'
    case 'LOW':
      return 'low'
    default:
      return 'unknown'
  }
}

function extractFixedVersion(vuln: OsvVulnDetail, packageName: string): string | null {
  for (const affected of vuln.affected ?? []) {
    if (affected.package?.name && affected.package.name !== packageName) continue
    for (const range of affected.ranges ?? []) {
      for (const event of range.events ?? []) {
        if (event.fixed) return event.fixed
      }
    }
  }
  return null
}

function extractReferenceUrl(vuln: OsvVulnDetail): string {
  const refs = vuln.references ?? []
  const preferred = refs.find((r) => r.type === 'ADVISORY' && r.url)
  if (preferred?.url) return preferred.url
  const web = refs.find((r) => r.type === 'WEB' && r.url)
  if (web?.url) return web.url
  const first = refs.find((r) => r.url)
  if (first?.url) return first.url
  return `https://osv.dev/vulnerability/${encodeURIComponent(vuln.id)}`
}

async function fetchVulnDetail(id: string, fetchImpl: typeof fetch): Promise<OsvVulnDetail | null> {
  try {
    const res = await fetchImpl(`${OSV_VULN_URL}${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) {
      logger.warn(`OSV advisory detail fetch returned ${res.status} for ${id}`)
      return null
    }
    return (await res.json()) as OsvVulnDetail
  } catch (err) {
    logger.warn(
      `Failed to fetch OSV advisory ${id}: ${err instanceof Error ? err.message : String(err)}`,
    )
    return null
  }
}

export type OsvEcosystem = 'npm' | 'Go' | 'Packagist'

export async function queryOsvVulnerabilities(
  packages: Array<{ name: string; version: string; ecosystem: OsvEcosystem }>,
  fetchImpl: typeof fetch = fetch,
): Promise<VulnerabilityInsertInput[]> {
  if (packages.length === 0) return []

  const matches: Array<{ pkg: { name: string; version: string }; vulnId: string }> = []
  const uniqueVulnIds = new Set<string>()

  for (let i = 0; i < packages.length; i += BATCH_CHUNK_SIZE) {
    const chunk = packages.slice(i, i + BATCH_CHUNK_SIZE)
    const res = await fetchImpl(OSV_BATCH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        queries: chunk.map((pkg) => ({
          package: { name: pkg.name, ecosystem: pkg.ecosystem },
          version: pkg.version,
        })),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (!res.ok) {
      throw new Error(`OSV.dev batch query failed with status ${res.status}`)
    }

    const data = (await res.json()) as OsvBatchResponse
    const results = data.results ?? []

    for (let j = 0; j < chunk.length; j++) {
      const vulns = results[j]?.vulns ?? []
      for (const vuln of vulns) {
        if (!vuln.id) continue
        matches.push({ pkg: chunk[j], vulnId: vuln.id })
        uniqueVulnIds.add(vuln.id)
      }
    }
  }

  if (matches.length === 0) return []

  const detailEntries = await mapWithConcurrency(
    Array.from(uniqueVulnIds),
    DETAIL_CONCURRENCY,
    async (id) => ({ id, detail: await fetchVulnDetail(id, fetchImpl) }),
  )
  const detailsById = new Map(detailEntries.map((entry) => [entry.id, entry.detail]))

  const seen = new Set<string>()
  const findings: VulnerabilityInsertInput[] = []

  for (const match of matches) {
    const dedupeKey = `${match.pkg.name}@${match.pkg.version}:${match.vulnId}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    const detail = detailsById.get(match.vulnId)
    findings.push({
      package_name: match.pkg.name,
      installed_version: match.pkg.version,
      advisory_id: match.vulnId,
      aliases: detail?.aliases ?? [],
      severity: normalizeSeverity(detail?.database_specific?.severity),
      fixed_version: detail ? extractFixedVersion(detail, match.pkg.name) : null,
      summary: detail?.summary ?? (detail?.details ? detail.details.slice(0, 240) : null),
      reference_url: detail
        ? extractReferenceUrl(detail)
        : `https://osv.dev/vulnerability/${encodeURIComponent(match.vulnId)}`,
    })
  }

  return findings
}
