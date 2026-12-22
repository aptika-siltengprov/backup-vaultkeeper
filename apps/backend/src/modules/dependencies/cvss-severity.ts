import type { DependencySeverity } from './dependencies.schemas.js'

export interface OsvSeverityEntry {
  type?: string
  score?: string
}

function scoreToSeverity(score: number): DependencySeverity {
  if (score >= 9.0) return 'critical'
  if (score >= 7.0) return 'high'
  if (score >= 4.0) return 'medium'
  if (score > 0) return 'low'
  return 'unknown'
}

function roundUpCvss3(value: number): number {
  const intInput = Math.round(value * 100_000)
  if (intInput % 10_000 === 0) return intInput / 100_000
  return (Math.floor(intInput / 10_000) + 1) / 10
}

function parseVectorMetrics(vector: string): Map<string, string> {
  const metrics = new Map<string, string>()
  const parts = vector.trim().split('/')
  for (let i = 1; i < parts.length; i++) {
    const [key, val] = parts[i].split(':')
    if (key && val) metrics.set(key.toUpperCase(), val.toUpperCase())
  }
  return metrics
}

const CVSS3_AV: Record<string, number> = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }
const CVSS3_AC: Record<string, number> = { L: 0.77, H: 0.44 }
const CVSS3_PR_UNCHANGED: Record<string, number> = { N: 0.85, L: 0.62, H: 0.27 }
const CVSS3_PR_CHANGED: Record<string, number> = { N: 0.85, L: 0.68, H: 0.5 }
const CVSS3_UI: Record<string, number> = { N: 0.85, R: 0.62 }
const CVSS3_CIA: Record<string, number> = { N: 0, L: 0.22, H: 0.56 }

function scoreCvss3(vector: string): number | null {
  const m = parseVectorMetrics(vector)
  const scope = m.get('S')
  const av = CVSS3_AV[m.get('AV') ?? '']
  const ac = CVSS3_AC[m.get('AC') ?? '']
  const prMap = scope === 'C' ? CVSS3_PR_CHANGED : CVSS3_PR_UNCHANGED
  const pr = prMap[m.get('PR') ?? '']
  const ui = CVSS3_UI[m.get('UI') ?? '']
  const c = CVSS3_CIA[m.get('C') ?? '']
  const i = CVSS3_CIA[m.get('I') ?? '']
  const a = CVSS3_CIA[m.get('A') ?? '']

  if (
    (scope !== 'U' && scope !== 'C') ||
    av === undefined ||
    ac === undefined ||
    pr === undefined ||
    ui === undefined ||
    c === undefined ||
    i === undefined ||
    a === undefined
  ) {
    return null
  }

  const iss = 1 - (1 - c) * (1 - i) * (1 - a)
  if (iss <= 0) return 0

  const impact = scope === 'U' ? 6.42 * iss : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15)
  if (impact <= 0) return 0

  const exploitability = 8.22 * av * ac * pr * ui
  const raw = scope === 'U' ? impact + exploitability : 1.08 * (impact + exploitability)
  return roundUpCvss3(Math.min(raw, 10))
}

const CVSS4_AV: Record<string, number> = { N: 1.0, A: 0.8, L: 0.65, P: 0.35 }
const CVSS4_AC: Record<string, number> = { L: 1.0, H: 0.72 }
const CVSS4_AT: Record<string, number> = { N: 1.0, P: 0.8 }
const CVSS4_PR: Record<string, number> = { N: 1.0, L: 0.82, H: 0.62 }
const CVSS4_UI: Record<string, number> = { N: 1.0, P: 0.86, A: 0.75 }
const CVSS4_IMPACT: Record<string, number> = { N: 0, L: 0.25, H: 0.56 }

function scoreCvss4(vector: string): number | null {
  const m = parseVectorMetrics(vector)
  const av = CVSS4_AV[m.get('AV') ?? '']
  const ac = CVSS4_AC[m.get('AC') ?? '']
  const at = CVSS4_AT[m.get('AT') ?? '']
  const pr = CVSS4_PR[m.get('PR') ?? '']
  const ui = CVSS4_UI[m.get('UI') ?? '']
  const vc = CVSS4_IMPACT[m.get('VC') ?? '']
  const vi = CVSS4_IMPACT[m.get('VI') ?? '']
  const va = CVSS4_IMPACT[m.get('VA') ?? '']
  const sc = CVSS4_IMPACT[m.get('SC') ?? '']
  const si = CVSS4_IMPACT[m.get('SI') ?? '']
  const sa = CVSS4_IMPACT[m.get('SA') ?? '']

  if (
    av === undefined ||
    ac === undefined ||
    at === undefined ||
    pr === undefined ||
    ui === undefined ||
    vc === undefined ||
    vi === undefined ||
    va === undefined ||
    sc === undefined ||
    si === undefined ||
    sa === undefined
  ) {
    return null
  }

  const vulnImpact = 1 - (1 - vc) * (1 - vi) * (1 - va)
  const subImpact = 1 - (1 - sc) * (1 - si) * (1 - sa)
  const combinedImpact = Math.min(1, vulnImpact + subImpact * 0.45)
  if (combinedImpact <= 0) return 0

  const exploitability = av * ac * at * pr * ui
  const raw = Math.min(10, combinedImpact * 5.2 + exploitability * (2.6 + combinedImpact * 2.2))
  return Math.round(raw * 10) / 10
}

export function severityFromCvssVector(vector: string): DependencySeverity {
  const trimmed = vector.trim()
  let score: number | null = null
  if (trimmed.startsWith('CVSS:3.0/') || trimmed.startsWith('CVSS:3.1/')) {
    score = scoreCvss3(trimmed)
  } else if (trimmed.startsWith('CVSS:4.0/')) {
    score = scoreCvss4(trimmed)
  } else if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const numeric = Number(trimmed)
    if (Number.isFinite(numeric) && numeric >= 0 && numeric <= 10) {
      score = numeric
    }
  }
  return score !== null ? scoreToSeverity(score) : 'unknown'
}

export function resolveSeverityFromEntries(
  entries: OsvSeverityEntry[] | undefined,
): DependencySeverity {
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
