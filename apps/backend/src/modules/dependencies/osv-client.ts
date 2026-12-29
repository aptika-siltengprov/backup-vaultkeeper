import aeCvss from 'ae-cvss-calculator'
import { logger } from '../../utils/logger.js'

const { Cvss3P0, Cvss3P1, Cvss4P0 } = aeCvss
import type { DependencySeverity } from './dependencies.schemas.js'
import { isCaseInsensitiveOsvEcosystem, type OsvEcosystem } from './ecosystems.js'
import {
  createRequestSignal,
  isTransientHttpStatus,
  mapWithConcurrency,
  readResponseTextWithLimit,
} from './http-utils.js'
import { compareSemver, parseSemver, type ParsedSemver } from './semver.js'

export type { OsvEcosystem } from './ecosystems.js'

const OSV_BATCH_URL = 'https://api.osv.dev/v1/querybatch'
const OSV_VULN_URL = 'https://api.osv.dev/v1/vulns/'
const BATCH_CHUNK_SIZE = 500
const DETAIL_CONCURRENCY = 6
const REQUEST_TIMEOUT_MS = 15_000
export const MAX_OSV_RESPONSE_BYTES = 10 * 1024 * 1024

export interface OsvVulnerabilityFinding {
  package_name: string
  installed_version: string
  advisory_id: string
  aliases: string[]
  severity: DependencySeverity
  fixed_version: string | null
  summary: string | null
  reference_url: string | null
}

interface OsvSeverityEntry {
  type?: string
  score?: string
}

interface OsvBatchResponse {
  results?: Array<{ vulns?: Array<{ id?: string }> }>
}

interface OsvVulnDetail {
  id: string
  aliases?: string[]
  summary?: string
  details?: string
  severity?: OsvSeverityEntry[]
  database_specific?: { severity?: string }
  affected?: Array<{
    package?: { name?: string; ecosystem?: string }
    severity?: OsvSeverityEntry[]
    ranges?: Array<{
      type?: string
      events?: Array<{ introduced?: string; fixed?: string }>
    }>
  }>
  references?: Array<{ type?: string; url?: string }>
}

function scoreToSeverity(score: number): DependencySeverity {
  if (score >= 9.0) return 'critical'
  if (score >= 7.0) return 'high'
  if (score >= 4.0) return 'medium'
  if (score > 0) return 'low'
  return 'unknown'
}

function scoreCvssVector(vector: string): number | null {
  try {
    if (vector.startsWith('CVSS:3.0/')) {
      const parsed = new Cvss3P0(vector)
      if (!parsed.isBaseFullyDefined()) return null
      const score = parsed.calculateScores().base
      return typeof score === 'number' && Number.isFinite(score) ? score : null
    }
    if (vector.startsWith('CVSS:3.1/')) {
      const parsed = new Cvss3P1(vector)
      if (!parsed.isBaseFullyDefined()) return null
      const score = parsed.calculateScores().base
      return typeof score === 'number' && Number.isFinite(score) ? score : null
    }
    if (vector.startsWith('CVSS:4.0/')) {
      const parsed = new Cvss4P0(vector)
      if (!parsed.isBaseFullyDefined()) return null
      const score = parsed.calculateScores().overall
      return typeof score === 'number' && Number.isFinite(score) ? score : null
    }
    if (/^\d+(?:\.\d+)?$/.test(vector)) {
      const numeric = Number(vector)
      if (Number.isFinite(numeric) && numeric >= 0 && numeric <= 10) {
        return numeric
      }
    }
  } catch {
    return null
  }
  return null
}

function severityFromCvssVector(vector: string): DependencySeverity {
  const score = scoreCvssVector(vector.trim())
  return score !== null ? scoreToSeverity(score) : 'unknown'
}

function resolveSeverityFromEntries(entries: OsvSeverityEntry[] | undefined): DependencySeverity {
  if (!entries || entries.length === 0) return 'unknown'
  const rank: Record<DependencySeverity, number> = {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1,
    unknown: 0,
  }
  let best: DependencySeverity = 'unknown'
  for (const entry of entries) {
    if (!entry.score) continue
    const candidate = severityFromCvssVector(entry.score)
    if (rank[candidate] > rank[best]) best = candidate
  }
  return best
}

function resolveDetailSeverity(
  detail: OsvVulnDetail | null | undefined,
  packageName?: string,
  ecosystem?: OsvEcosystem,
): DependencySeverity {
  if (!detail) return 'unknown'
  const dbSeverity = normalizeSeverity(detail.database_specific?.severity)
  if (dbSeverity !== 'unknown') return dbSeverity

  const topSeverity = resolveSeverityFromEntries(detail.severity)
  if (topSeverity !== 'unknown') return topSeverity

  for (const affected of detail.affected ?? []) {
    if (packageName && ecosystem) {
      if (!matchesAffectedPackage(affected.package, packageName, ecosystem)) continue
    } else if (packageName && affected.package?.name && affected.package.name !== packageName) {
      continue
    }
    const affSeverity = resolveSeverityFromEntries(affected.severity)
    if (affSeverity !== 'unknown') return affSeverity
  }

  return 'unknown'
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

const GIT_SHA_REGEX = /^[0-9a-f]{40}$/i

function matchesAffectedPackage(
  affectedPkg: { name?: string; ecosystem?: string } | undefined,
  packageName: string,
  ecosystem: OsvEcosystem,
): boolean {
  if (affectedPkg?.ecosystem && affectedPkg.ecosystem.toLowerCase() !== ecosystem.toLowerCase()) {
    return false
  }
  if (!affectedPkg?.name) return true
  if (isCaseInsensitiveOsvEcosystem(ecosystem)) {
    return affectedPkg.name.toLowerCase() === packageName.toLowerCase()
  }
  return affectedPkg.name === packageName
}

function extractFixedVersion(
  vuln: OsvVulnDetail,
  packageName: string,
  ecosystem: OsvEcosystem,
  installedVersion: string,
): string | null {
  const installed = parseSemver(installedVersion)
  let best: ParsedSemver | null = null

  for (const affected of vuln.affected ?? []) {
    if (!matchesAffectedPackage(affected.package, packageName, ecosystem)) continue
    for (const range of affected.ranges ?? []) {
      const rangeType = range.type?.toUpperCase()
      if (rangeType && rangeType !== 'SEMVER' && rangeType !== 'ECOSYSTEM') continue
      for (const event of range.events ?? []) {
        const candidate = event.fixed?.trim()
        if (!candidate || GIT_SHA_REGEX.test(candidate)) continue
        const parsed = parseSemver(candidate)
        if (!parsed) continue
        if (installed && compareSemver(parsed, installed) <= 0) continue
        if (!best || compareSemver(parsed, best) < 0) {
          best = parsed
        }
      }
    }
  }
  return best ? best.raw : null
}

function isSafeReferenceUrl(rawUrl: string | undefined): rawUrl is string {
  if (!rawUrl) return false
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function extractReferenceUrl(vuln: OsvVulnDetail): string {
  const refs = vuln.references ?? []
  const preferred = refs.find((r) => r.type === 'ADVISORY' && isSafeReferenceUrl(r.url))
  if (preferred?.url) return preferred.url
  const web = refs.find((r) => r.type === 'WEB' && isSafeReferenceUrl(r.url))
  if (web?.url) return web.url
  const first = refs.find((r) => isSafeReferenceUrl(r.url))
  if (first?.url) return first.url
  return `https://osv.dev/vulnerability/${encodeURIComponent(vuln.id)}`
}

interface OsvDetailLookupResult {
  detail: OsvVulnDetail | null
  transientError: boolean
}

async function fetchVulnDetail(
  id: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<OsvDetailLookupResult> {
  try {
    const res = await fetchImpl(`${OSV_VULN_URL}${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json' },
      signal: createRequestSignal(REQUEST_TIMEOUT_MS, signal),
    })
    if (!res.ok) {
      if (res.status !== 404) {
        logger.warn(`OSV advisory detail fetch returned ${res.status} for ${id}`)
      }
      return { detail: null, transientError: isTransientHttpStatus(res.status) }
    }
    const rawText = await readResponseTextWithLimit(
      res,
      MAX_OSV_RESPONSE_BYTES,
      `OSV advisory detail response for ${id}`,
    )
    return { detail: JSON.parse(rawText) as OsvVulnDetail, transientError: false }
  } catch (err) {
    if (signal?.aborted) {
      throw err
    }
    logger.warn(
      `Failed to fetch OSV advisory ${id}: ${err instanceof Error ? err.message : String(err)}`,
    )
    return { detail: null, transientError: true }
  }
}

export async function queryOsvVulnerabilities(
  packages: Array<{ name: string; version: string; ecosystem: OsvEcosystem }>,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<OsvVulnerabilityFinding[]> {
  signal?.throwIfAborted()
  if (packages.length === 0) return []

  const matches: Array<{
    pkg: { name: string; version: string; ecosystem: OsvEcosystem }
    vulnId: string
  }> = []
  const uniqueVulnIds = new Set<string>()

  for (let i = 0; i < packages.length; i += BATCH_CHUNK_SIZE) {
    signal?.throwIfAborted()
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
      signal: createRequestSignal(REQUEST_TIMEOUT_MS, signal),
    })

    if (!res.ok) {
      throw new Error(`OSV.dev batch query failed with status ${res.status}`)
    }

    const rawText = await readResponseTextWithLimit(
      res,
      MAX_OSV_RESPONSE_BYTES,
      'OSV batch query response',
    )
    const data = JSON.parse(rawText) as OsvBatchResponse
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
    async (id) => ({ id, ...(await fetchVulnDetail(id, fetchImpl, signal)) }),
    signal,
  )
  signal?.throwIfAborted()
  const transientDetailFailures = detailEntries.filter((entry) => entry.transientError).length
  if (uniqueVulnIds.size > 0 && transientDetailFailures / uniqueVulnIds.size >= 0.5) {
    throw new Error(
      `OSV.dev outage: ${transientDetailFailures}/${uniqueVulnIds.size} advisory detail lookups failed transiently`,
    )
  }

  const detailsById = new Map(detailEntries.map((entry) => [entry.id, entry.detail]))
  const aliasDetailCache = new Map<string, OsvVulnDetail | null>()

  const resolveAliasSeverity = async (
    detail: OsvVulnDetail | null | undefined,
    packageName?: string,
    ecosystem?: OsvEcosystem,
  ): Promise<DependencySeverity> => {
    const firstAlias = detail?.aliases?.find(
      (alias) => alias.startsWith('GHSA-') || alias.startsWith('CVE-'),
    )
    if (!firstAlias) return 'unknown'
    if (detailsById.has(firstAlias)) {
      return resolveDetailSeverity(detailsById.get(firstAlias), packageName, ecosystem)
    }
    if (!aliasDetailCache.has(firstAlias)) {
      signal?.throwIfAborted()
      const aliasResult = await fetchVulnDetail(firstAlias, fetchImpl, signal)
      aliasDetailCache.set(firstAlias, aliasResult.detail)
    }
    return resolveDetailSeverity(aliasDetailCache.get(firstAlias), packageName, ecosystem)
  }

  const seen = new Set<string>()
  const findings: OsvVulnerabilityFinding[] = []

  for (const match of matches) {
    const dedupeKey = `${match.pkg.name}@${match.pkg.version}:${match.vulnId}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    const detail = detailsById.get(match.vulnId)
    let severity = resolveDetailSeverity(detail, match.pkg.name, match.pkg.ecosystem)
    if (severity === 'unknown' && detail) {
      severity = await resolveAliasSeverity(detail, match.pkg.name, match.pkg.ecosystem)
    }
    findings.push({
      package_name: match.pkg.name,
      installed_version: match.pkg.version,
      advisory_id: match.vulnId,
      aliases: detail?.aliases ?? [],
      severity,
      fixed_version: detail
        ? extractFixedVersion(detail, match.pkg.name, match.pkg.ecosystem, match.pkg.version)
        : null,
      summary: detail?.summary ?? (detail?.details ? detail.details.slice(0, 240) : null),
      reference_url: detail
        ? extractReferenceUrl(detail)
        : `https://osv.dev/vulnerability/${encodeURIComponent(match.vulnId)}`,
    })
  }

  return findings
}
