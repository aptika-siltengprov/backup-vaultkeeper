import { db } from '../../db.js'
import { getTargetById } from './dependency-targets.store.js'
import type {
  DependencyEcosystem,
  DependencyPackageRecord,
  DependencyScanRecord,
  DependencySeverity,
  DependencySnapshotResponse,
  DependencyUpdateType,
  DependencyVulnerabilityRecord,
} from './dependencies.schemas.js'
import { MAX_SCAN_HISTORY_PER_TARGET } from './dependency-scans.store.js'

interface PackageRow {
  id: number
  target_id: number
  name: string
  current_version: string
  latest_version: string | null
  update_type: DependencyUpdateType
  is_direct: number
  is_dev: number
  ecosystem: DependencyEcosystem
}

interface VulnerabilityRow {
  id: number
  target_id: number
  package_name: string
  installed_version: string
  advisory_id: string
  aliases_json: string
  severity: DependencySeverity
  fixed_version: string | null
  summary: string | null
  reference_url: string | null
}

function mapPackageRow(row: PackageRow): DependencyPackageRecord {
  return {
    id: row.id,
    target_id: row.target_id,
    name: row.name,
    current_version: row.current_version,
    latest_version: row.latest_version,
    update_type: row.update_type,
    is_direct: row.is_direct === 1,
    is_dev: row.is_dev === 1,
    ecosystem: row.ecosystem,
  }
}

function mapVulnerabilityRow(row: VulnerabilityRow): DependencyVulnerabilityRecord {
  let aliases: string[] = []
  try {
    const parsed = JSON.parse(row.aliases_json) as unknown
    if (Array.isArray(parsed)) {
      aliases = parsed.filter((item): item is string => typeof item === 'string')
    }
  } catch {
    aliases = []
  }

  return {
    id: row.id,
    target_id: row.target_id,
    package_name: row.package_name,
    installed_version: row.installed_version,
    advisory_id: row.advisory_id,
    aliases,
    severity: row.severity,
    fixed_version: row.fixed_version,
    summary: row.summary,
    reference_url: row.reference_url,
  }
}

export function getTargetSnapshot(targetId: number): DependencySnapshotResponse {
  const target = getTargetById(targetId)

  const scans = db
    .prepare('SELECT * FROM dependency_scans WHERE target_id = ? ORDER BY id DESC LIMIT ?')
    .all(targetId, MAX_SCAN_HISTORY_PER_TARGET) as DependencyScanRecord[]

  const pkgRows = db
    .prepare(
      `SELECT * FROM dependency_packages
       WHERE target_id = ?
       ORDER BY is_direct DESC, name ASC`,
    )
    .all(targetId) as PackageRow[]

  const vulnRows = db
    .prepare(
      `SELECT * FROM dependency_vulnerabilities
       WHERE target_id = ?
       ORDER BY
         CASE severity
           WHEN 'critical' THEN 0
           WHEN 'high' THEN 1
           WHEN 'medium' THEN 2
           WHEN 'low' THEN 3
           ELSE 4
         END,
         package_name ASC`,
    )
    .all(targetId) as VulnerabilityRow[]

  const latestSuccessScan = db
    .prepare(
      `SELECT * FROM dependency_scans
       WHERE target_id = ? AND status = 'success'
       ORDER BY id DESC
       LIMIT 1`,
    )
    .get(targetId) as DependencyScanRecord | undefined

  return {
    target,
    latest_scan: scans[0] ?? null,
    latest_success_scan: latestSuccessScan ?? null,
    packages: pkgRows.map(mapPackageRow),
    vulnerabilities: vulnRows.map(mapVulnerabilityRow),
    scans,
  }
}
