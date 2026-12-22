import { CVSS30, CVSS31, CVSS40 } from '@pandatix/js-cvss'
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

function scoreCvssVector(vector: string): number | null {
  try {
    if (vector.startsWith('CVSS:3.0/')) {
      return new CVSS30(vector).BaseScore()
    }
    if (vector.startsWith('CVSS:3.1/')) {
      return new CVSS31(vector).BaseScore()
    }
    if (vector.startsWith('CVSS:4.0/')) {
      return new CVSS40(vector).Score()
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

export function severityFromCvssVector(vector: string): DependencySeverity {
  const score = scoreCvssVector(vector.trim())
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
