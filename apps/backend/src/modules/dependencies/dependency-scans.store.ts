import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { db } from '../../db.js'
import { AppError } from '../../utils/app-error.js'
import type {
  DependencyEcosystem,
  DependencyLockfileType,
  DependencyScanRecord,
  DependencySeverity,
  DependencyTriggerType,
  DependencyUpdateType,
} from './dependencies.schemas.js'

export const MAX_SCAN_HISTORY_PER_TARGET = 30
export const STALE_SCAN_TIMEOUT_MS = 15 * 60 * 1000

export interface PackageInsertInput {
  name: string
  current_version: string
  latest_version: string | null
  update_type: DependencyUpdateType
  is_direct: boolean
  is_dev: boolean
  ecosystem: DependencyEcosystem
}

export interface VulnerabilityInsertInput {
  package_name: string
  installed_version: string
  advisory_id: string
  aliases: string[]
  severity: DependencySeverity
  fixed_version: string | null
  summary: string | null
  reference_url: string | null
}

export interface ScanSuccessCounts {
  lockfile_type: DependencyLockfileType | null
  total_packages: number
  direct_packages: number
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
  vuln_unknown: number
}

function pruneOldScans(targetId: number): void {
  db.prepare(
    `DELETE FROM dependency_scans
     WHERE target_id = ?
       AND id NOT IN (
         SELECT id FROM dependency_scans
         WHERE target_id = ?
         ORDER BY id DESC
         LIMIT ?
       )
       AND id != COALESCE((
         SELECT id FROM dependency_scans
         WHERE target_id = ? AND status = 'success'
         ORDER BY id DESC
         LIMIT 1
       ), -1)`,
  ).run(targetId, targetId, MAX_SCAN_HISTORY_PER_TARGET, targetId)
}

export function createRunningScan(
  targetId: number,
  triggerType: DependencyTriggerType,
): DependencyScanRecord {
  const startedAt = new Date().toISOString()

  return db.transaction(() => {
    const staleBeforeIso = new Date(Date.now() - STALE_SCAN_TIMEOUT_MS).toISOString()
    db.prepare(
      `UPDATE dependency_scans
       SET status = 'failed',
           error_message = 'Scan timed out or process exited before completion',
           finished_at = ?
       WHERE target_id = ? AND status = 'running' AND started_at < ?`,
    ).run(startedAt, targetId, staleBeforeIso)

    const existing = db
      .prepare("SELECT id FROM dependency_scans WHERE target_id = ? AND status = 'running' LIMIT 1")
      .get(targetId) as { id: number } | undefined

    if (existing) {
      throw new AppError('A scan is already running for this target', 409)
    }

    let info: { lastInsertRowid: number | bigint }
    try {
      info = db
        .prepare(
          `INSERT INTO dependency_scans (target_id, status, trigger_type, started_at)
           VALUES (?, 'running', ?, ?)`,
        )
        .run(targetId, triggerType, startedAt)
    } catch (err) {
      if (err instanceof Error && 'code' in err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new AppError('A scan is already running for this target', 409)
      }
      throw err
    }

    return db
      .prepare('SELECT * FROM dependency_scans WHERE id = ?')
      .get(Number(info.lastInsertRowid)) as DependencyScanRecord
  })()
}

export function completeScanSuccess(
  targetId: number,
  scanId: number,
  counts: ScanSuccessCounts,
  packages: PackageInsertInput[],
  vulnerabilities: VulnerabilityInsertInput[],
  commitSha: string | null = null,
): DependencyScanRecord | null {
  const finishedAt = new Date().toISOString()

  return db.transaction(() => {
    const updateResult = db
      .prepare(
        `UPDATE dependency_scans
         SET status = 'success',
             commit_sha = ?,
             lockfile_type = ?,
             total_packages = ?,
             direct_packages = ?,
             outdated_major = ?,
             outdated_minor = ?,
             outdated_patch = ?,
             vuln_critical = ?,
             vuln_high = ?,
             vuln_medium = ?,
             vuln_low = ?,
             vuln_unknown = ?,
             error_message = NULL,
             finished_at = ?
         WHERE id = ? AND target_id = ? AND status = 'running'`,
      )
      .run(
        commitSha,
        counts.lockfile_type,
        counts.total_packages,
        counts.direct_packages,
        counts.outdated_major,
        counts.outdated_minor,
        counts.outdated_patch,
        counts.vuln_critical,
        counts.vuln_high,
        counts.vuln_medium,
        counts.vuln_low,
        counts.vuln_unknown,
        finishedAt,
        scanId,
        targetId,
      )

    if (updateResult.changes !== 1) {
      const existing = db.prepare('SELECT * FROM dependency_scans WHERE id = ?').get(scanId) as
        DependencyScanRecord | undefined
      return existing ?? null
    }

    db.prepare('DELETE FROM dependency_packages WHERE target_id = ?').run(targetId)
    db.prepare('DELETE FROM dependency_vulnerabilities WHERE target_id = ?').run(targetId)

    const insertPkg = db.prepare(
      `INSERT INTO dependency_packages (
         target_id, name, current_version, latest_version, update_type, is_direct, is_dev, ecosystem
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    for (const pkg of packages) {
      insertPkg.run(
        targetId,
        pkg.name,
        pkg.current_version,
        pkg.latest_version,
        pkg.update_type,
        pkg.is_direct ? 1 : 0,
        pkg.is_dev ? 1 : 0,
        pkg.ecosystem,
      )
    }

    const insertVuln = db.prepare(
      `INSERT INTO dependency_vulnerabilities (
         target_id, package_name, installed_version, advisory_id, aliases_json, severity, fixed_version, summary, reference_url
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    for (const vuln of vulnerabilities) {
      insertVuln.run(
        targetId,
        vuln.package_name,
        vuln.installed_version,
        vuln.advisory_id,
        JSON.stringify(vuln.aliases),
        vuln.severity,
        vuln.fixed_version,
        vuln.summary,
        vuln.reference_url,
      )
    }

    db.prepare(
      `UPDATE dependency_targets
       SET last_scan_at = ?, last_scan_status = 'success', updated_at = ?
       WHERE id = ?`,
    ).run(finishedAt, finishedAt, targetId)

    pruneOldScans(targetId)

    const updated = db.prepare('SELECT * FROM dependency_scans WHERE id = ?').get(scanId) as
      DependencyScanRecord | undefined
    return updated ?? null
  })()
}

export function completeScanFailure(
  targetId: number,
  scanId: number,
  errorMessage: string,
): DependencyScanRecord | null {
  const finishedAt = new Date().toISOString()

  return db.transaction(() => {
    const updateResult = db
      .prepare(
        `UPDATE dependency_scans
         SET status = 'failed', error_message = ?, finished_at = ?
         WHERE id = ? AND target_id = ? AND status = 'running'`,
      )
      .run(errorMessage, finishedAt, scanId, targetId)

    if (updateResult.changes !== 1) {
      const existing = db.prepare('SELECT * FROM dependency_scans WHERE id = ?').get(scanId) as
        DependencyScanRecord | undefined
      return existing ?? null
    }

    db.prepare(
      `UPDATE dependency_targets
       SET last_scan_at = ?, last_scan_status = 'failed', updated_at = ?
       WHERE id = ?`,
    ).run(finishedAt, finishedAt, targetId)

    pruneOldScans(targetId)

    const updated = db.prepare('SELECT * FROM dependency_scans WHERE id = ?').get(scanId) as
      DependencyScanRecord | undefined
    return updated ?? null
  })()
}

export interface ReconcileStaleScansOptions {
  nowMs?: number
  staleTimeoutMs?: number
  tempDir?: string
}

export interface ReconcileStaleScansResult {
  failedScans: number
  removedTempDirs: number
}

const TEMP_GIT_DIR_PREFIX = 'meeatwork-dep-git-'

export function reconcileStaleDependencyScans(
  options: ReconcileStaleScansOptions = {},
): ReconcileStaleScansResult {
  const nowMs = options.nowMs ?? Date.now()
  const staleTimeoutMs = options.staleTimeoutMs ?? STALE_SCAN_TIMEOUT_MS
  const tempDir = options.tempDir ?? os.tmpdir()
  const nowIso = new Date(nowMs).toISOString()
  const staleBeforeIso = new Date(nowMs - staleTimeoutMs).toISOString()

  const result = db
    .prepare(
      `UPDATE dependency_scans
       SET status = 'failed',
           error_message = 'Scan timed out or process exited before completion',
           finished_at = ?
       WHERE status = 'running' AND started_at < ?`,
    )
    .run(nowIso, staleBeforeIso)

  let removedTempDirs = 0
  try {
    const entries = fs.readdirSync(tempDir, { withFileTypes: true })
    const cutoffMs = nowMs - staleTimeoutMs
    for (const entry of entries) {
      if (!entry.isDirectory() || !entry.name.startsWith(TEMP_GIT_DIR_PREFIX)) {
        continue
      }
      const fullPath = path.join(tempDir, entry.name)
      try {
        const stat = fs.statSync(fullPath)
        if (stat.mtimeMs < cutoffMs) {
          fs.rmSync(fullPath, { recursive: true, force: true })
          removedTempDirs += 1
        }
      } catch {
        // Ignore entries removed concurrently or inaccessible
      }
    }
  } catch {
    // Ignore unreadable temp directory
  }

  return {
    failedScans: result.changes,
    removedTempDirs,
  }
}
