import { db } from '../../db.js'
import { getProjectById, listProjects } from '../projects/index.js'
import { getTasksSummariesByProjectIds } from '../tasks/index.js'
import { getBackupSummariesByProjectIds } from '../backup/index.js'
import { getUptimeSummariesByProjectIds } from '../uptime/index.js'
import { getDependenciesSummariesByProjectIds } from '../dependencies/index.js'
import type { ProjectHubSummaryItem } from './project-hub.schemas.js'

interface PinRow {
  project_id: number
  created_at: string
}

export function pinProject(userId: string, projectId: number): void {
  getProjectById(projectId)

  db.prepare(
    `
    INSERT INTO project_pins (user_id, project_id, position)
    VALUES (?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM project_pins WHERE user_id = ?))
    ON CONFLICT(user_id, project_id) DO NOTHING
    `,
  ).run(userId, projectId, userId)
}

export function unpinProject(userId: string, projectId: number): void {
  db.prepare('DELETE FROM project_pins WHERE user_id = ? AND project_id = ?').run(userId, projectId)
}

export function listProjectHubSummaries(userId: string): ProjectHubSummaryItem[] {
  const projects = listProjects(false)
  const projectIds = projects.map((p) => p.id)
  const tasksMap = getTasksSummariesByProjectIds(projectIds)
  const backupMap = getBackupSummariesByProjectIds(projectIds)
  const uptimeMap = getUptimeSummariesByProjectIds(projectIds)
  const dependenciesMap = getDependenciesSummariesByProjectIds(projectIds)
  const pinRows = db
    .prepare('SELECT project_id, created_at FROM project_pins WHERE user_id = ?')
    .all(userId) as PinRow[]
  const pinMap = new Map(pinRows.map((r) => [r.project_id, r.created_at]))

  return projects.map((project) => {
    const pinnedAt = pinMap.get(project.id) ?? null
    const tasks = tasksMap.get(project.id) ?? {
      activeCount: 0,
      overdueCount: 0,
      inProgressCount: 0,
      nextMilestone: null,
    }
    const backup = backupMap.get(project.id) ?? {
      configured: false,
      lastJobStatus: null,
      lastJobAt: null,
      nextScheduleRun: null,
      defaultStorageTargetName: null,
      overdue: false,
      overdue_since: null,
      lastVerificationStatus: null,
      lastVerifiedAt: null,
    }
    const uptime = uptimeMap.get(project.id) ?? {
      configured: false,
      health: 'unknown' as const,
      monitorsUp: 0,
      monitorsTotal: 0,
      openIncidents: 0,
    }
    const dependencies = dependenciesMap.get(project.id) ?? {
      configured: false,
      target_count: 0,
      outdated_major: 0,
      outdated_minor: 0,
      outdated_patch: 0,
      vuln_critical: 0,
      vuln_high: 0,
      vuln_medium: 0,
      vuln_low: 0,
      last_scan_status: null,
      last_scan_at: null,
    }
    return {
      id: project.id,
      name: project.name,
      key: project.key,
      description: project.description ?? null,
      logoUrl: project.logoPath ?? null,
      tags: project.tags ?? [],
      updatedAt: project.updatedAt,
      pinned: pinnedAt !== null,
      pinnedAt,
      tasks,
      backup,
      uptime,
      dependencies,
    }
  })
}
