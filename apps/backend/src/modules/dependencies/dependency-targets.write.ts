import { db } from '../../db.js'
import { config } from '../../config/index.js'
import { AppError } from '../../utils/app-error.js'
import { assertGitCredentialMatchesRepoUrl } from './git-origin.js'
import { getGitCredentialById } from './git-credentials.store.js'
import {
  validateGitBranch,
  validateGitRepoUrl,
  validateGitRepoUrlNotSSRF,
  validateGitSubpath,
} from './git-source-fetcher.js'
import { resolveAndValidateLocalPath } from './safe-file-read.js'
import { assertProjectModifiable, getTargetById } from './dependency-targets.store.js'
import type {
  CreateDependencyTargetInput,
  DependencyEcosystem,
  DependencySourceType,
  DependencyTargetRecord,
  UpdateDependencyTargetInput,
} from './dependencies.schemas.js'

interface ExistingTargetRow {
  id: number
  project_id: number
  name: string
  source_type: DependencySourceType
  ecosystem: DependencyEcosystem
  repo_url: string | null
  branch: string | null
  git_credential_id: number | null
  local_path: string | null
  subpath: string | null
  schedule: string
}

export interface TargetWriteOptions {
  allowedRoots?: string[]
  validateRepoUrlNotSSRF?: (repoUrl: string) => Promise<void>
}

function validateTargetSourceFields(
  fields: {
    source_type: DependencySourceType
    local_path: string | null
    repo_url: string | null
    branch: string | null
    git_credential_id: number | null
    subpath: string | null
  },
  allowedRoots: string[],
): {
  local_path: string | null
  repo_url: string | null
  branch: string | null
  git_credential_id: number | null
  subpath: string | null
} {
  if (fields.source_type === 'local') {
    if (!fields.local_path) {
      throw new AppError('Local path is required for local dependency targets', 400)
    }
    resolveAndValidateLocalPath(fields.local_path, fields.subpath, allowedRoots)
    return {
      local_path: fields.local_path,
      repo_url: null,
      branch: null,
      git_credential_id: null,
      subpath: fields.subpath,
    }
  }

  if (!fields.repo_url) {
    throw new AppError('Repository URL is required for git dependency targets', 400)
  }
  const validatedRepoUrl = validateGitRepoUrl(fields.repo_url)
  const validatedBranch = validateGitBranch(fields.branch)
  const cleanSubpath = validateGitSubpath(fields.subpath)
  if (fields.git_credential_id !== null) {
    const credential = getGitCredentialById(fields.git_credential_id)
    assertGitCredentialMatchesRepoUrl(validatedRepoUrl, credential.allowed_origin)
  }
  return {
    local_path: null,
    repo_url: validatedRepoUrl,
    branch: validatedBranch,
    git_credential_id: fields.git_credential_id,
    subpath: cleanSubpath,
  }
}

export async function createTarget(
  projectId: number,
  input: CreateDependencyTargetInput,
  options: TargetWriteOptions = {},
): Promise<DependencyTargetRecord> {
  const allowedRoots = options.allowedRoots ?? config.dependencyLocalRoots
  const checkSSRF = options.validateRepoUrlNotSSRF ?? validateGitRepoUrlNotSSRF

  assertProjectModifiable(projectId)
  const normalized = validateTargetSourceFields(
    {
      source_type: input.source_type,
      local_path: input.local_path ?? null,
      repo_url: input.repo_url ?? null,
      branch: input.branch ?? null,
      git_credential_id: input.git_credential_id ?? null,
      subpath: input.subpath ?? null,
    },
    allowedRoots,
  )

  if (input.source_type === 'git' && normalized.repo_url) {
    await checkSSRF(normalized.repo_url)
  }

  const now = new Date().toISOString()
  const info = db
    .prepare(
      `INSERT INTO dependency_targets (
         project_id, name, source_type, ecosystem, repo_url, branch, git_credential_id,
         local_path, subpath, schedule, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      projectId,
      input.name,
      input.source_type,
      input.ecosystem,
      normalized.repo_url,
      normalized.branch,
      normalized.git_credential_id,
      normalized.local_path,
      normalized.subpath,
      input.schedule,
      now,
      now,
    )

  return getTargetById(Number(info.lastInsertRowid))
}

export async function updateTarget(
  targetId: number,
  input: UpdateDependencyTargetInput,
  options: TargetWriteOptions = {},
): Promise<DependencyTargetRecord> {
  const allowedRoots = options.allowedRoots ?? config.dependencyLocalRoots
  const checkSSRF = options.validateRepoUrlNotSSRF ?? validateGitRepoUrlNotSSRF

  const current = db.prepare('SELECT * FROM dependency_targets WHERE id = ?').get(targetId) as
    ExistingTargetRow | undefined
  if (!current) {
    throw new AppError('Dependency target not found', 404)
  }

  assertProjectModifiable(current.project_id)

  const nextEcosystem = input.ecosystem ?? current.ecosystem
  const nextSourceType = input.source_type ?? current.source_type
  const normalized = validateTargetSourceFields(
    {
      source_type: nextSourceType,
      local_path: input.local_path !== undefined ? input.local_path : current.local_path,
      repo_url: input.repo_url !== undefined ? input.repo_url : current.repo_url,
      branch: input.branch !== undefined ? input.branch : current.branch,
      git_credential_id:
        input.git_credential_id !== undefined ? input.git_credential_id : current.git_credential_id,
      subpath: input.subpath !== undefined ? input.subpath : current.subpath,
    },
    allowedRoots,
  )

  const switchingToGit = current.source_type !== 'git' && nextSourceType === 'git'
  const repoUrlChanged = normalized.repo_url !== current.repo_url
  if (nextSourceType === 'git' && normalized.repo_url && (switchingToGit || repoUrlChanged)) {
    await checkSSRF(normalized.repo_url)
  }

  const sourceOrEcosystemChanged =
    nextEcosystem !== current.ecosystem ||
    nextSourceType !== current.source_type ||
    normalized.repo_url !== current.repo_url ||
    normalized.branch !== current.branch ||
    normalized.local_path !== current.local_path ||
    normalized.subpath !== current.subpath

  const now = new Date().toISOString()
  db.transaction(() => {
    if (sourceOrEcosystemChanged) {
      const running = db
        .prepare(
          "SELECT id FROM dependency_scans WHERE target_id = ? AND status = 'running' LIMIT 1",
        )
        .get(targetId) as { id: number } | undefined
      if (running) {
        throw new AppError('Cannot change target source or ecosystem while a scan is running', 409)
      }

      db.prepare('DELETE FROM dependency_packages WHERE target_id = ?').run(targetId)
      db.prepare('DELETE FROM dependency_vulnerabilities WHERE target_id = ?').run(targetId)
    }

    db.prepare(
      `UPDATE dependency_targets
       SET name = ?, source_type = ?, ecosystem = ?, repo_url = ?, branch = ?,
           git_credential_id = ?, local_path = ?, subpath = ?, schedule = ?,
           last_scan_at = CASE WHEN ? THEN NULL ELSE last_scan_at END,
           last_scan_status = CASE WHEN ? THEN NULL ELSE last_scan_status END,
           updated_at = ?
       WHERE id = ?`,
    ).run(
      input.name ?? current.name,
      nextSourceType,
      nextEcosystem,
      normalized.repo_url,
      normalized.branch,
      normalized.git_credential_id,
      normalized.local_path,
      normalized.subpath,
      input.schedule ?? current.schedule,
      sourceOrEcosystemChanged ? 1 : 0,
      sourceOrEcosystemChanged ? 1 : 0,
      now,
      targetId,
    )
  })()

  return getTargetById(targetId)
}

export function deleteTarget(targetId: number): void {
  const current = db
    .prepare('SELECT id, project_id FROM dependency_targets WHERE id = ?')
    .get(targetId) as { id: number; project_id: number } | undefined
  if (!current) {
    throw new AppError('Dependency target not found', 404)
  }
  assertProjectModifiable(current.project_id)
  db.prepare('DELETE FROM dependency_targets WHERE id = ?').run(targetId)
}
