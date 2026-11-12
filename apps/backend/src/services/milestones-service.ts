import { db } from '../db.js'
import { AppError } from '../utils/app-error.js'
import type {
  CreateMilestoneInput,
  UpdateMilestoneInput,
  MilestoneRecord,
  MilestoneWithCounts,
} from '../types/milestones-schemas.js'

interface MilestoneRow {
  id: number
  project_id: number
  name: string
  target_date: string | null
  state: 'open' | 'closed'
  created_at: string
  updated_at: string
}

function mapRow(row: MilestoneRow): MilestoneRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    targetDate: row.target_date,
    state: row.state,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function listMilestonesForProject(projectId: number): MilestoneWithCounts[] {
  const project = db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId)
  if (!project) {
    throw new AppError('Project not found', 404)
  }

  const query = `
    SELECT
      m.id,
      m.project_id,
      m.name,
      m.target_date,
      m.state,
      m.created_at,
      m.updated_at,
      COALESCE(SUM(CASE WHEN t.id IS NOT NULL AND t.archived_at IS NULL THEN 1 ELSE 0 END), 0) as total_task_count,
      COALESCE(SUM(CASE WHEN t.id IS NOT NULL AND t.archived_at IS NULL AND t.status != 'done' THEN 1 ELSE 0 END), 0) as unfinished_task_count
    FROM milestones m
    LEFT JOIN tasks t ON t.milestone_id = m.id
    WHERE m.project_id = ?
    GROUP BY m.id
    ORDER BY
      CASE WHEN m.state = 'open' THEN 0 ELSE 1 END,
      CASE WHEN m.target_date IS NULL THEN 1 ELSE 0 END,
      m.target_date ASC,
      m.id ASC
  `

  const rows = db.prepare(query).all(projectId) as (MilestoneRow & {
    total_task_count: number
    unfinished_task_count: number
  })[]

  return rows.map((r) => ({
    ...mapRow(r),
    totalTaskCount: r.total_task_count,
    unfinishedTaskCount: r.unfinished_task_count,
  }))
}

export function createMilestone(projectId: number, input: CreateMilestoneInput): MilestoneRecord {
  const project = db.prepare('SELECT id, archived_at FROM projects WHERE id = ?').get(projectId) as
    { id: number; archived_at: string | null } | undefined

  if (!project) {
    throw new AppError('Project not found', 404)
  }

  if (project.archived_at !== null) {
    throw new AppError('Cannot create milestone in an archived project', 400)
  }

  const now = new Date().toISOString()
  const targetDate = input.targetDate ?? null

  const info = db
    .prepare(
      `
      INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
      VALUES (?, ?, ?, 'open', ?, ?)
    `,
    )
    .run(projectId, input.name, targetDate, now, now)

  const created = db
    .prepare('SELECT * FROM milestones WHERE id = ?')
    .get(info.lastInsertRowid) as MilestoneRow
  return mapRow(created)
}

export function updateMilestone(milestoneId: number, input: UpdateMilestoneInput): MilestoneRecord {
  const current = db.prepare('SELECT * FROM milestones WHERE id = ?').get(milestoneId) as
    MilestoneRow | undefined
  if (!current) {
    throw new AppError('Milestone not found', 404)
  }

  // Check parent project archived state
  const project = db
    .prepare('SELECT archived_at FROM projects WHERE id = ?')
    .get(current.project_id) as { archived_at: string | null } | undefined

  if (project?.archived_at !== null) {
    throw new AppError('Cannot modify milestone in an archived project', 400)
  }

  const now = new Date().toISOString()
  const name = input.name !== undefined ? input.name : current.name
  const targetDate = input.targetDate !== undefined ? input.targetDate : current.target_date

  let state = current.state
  if (input.state !== undefined && input.state !== current.state) {
    if (input.state === 'closed') {
      // Check for unarchived non-done tasks
      const unfinished = db
        .prepare(
          `
          SELECT COUNT(*) as count
          FROM tasks
          WHERE milestone_id = ? AND archived_at IS NULL AND status != 'done'
        `,
        )
        .get(milestoneId) as { count: number }

      if (unfinished.count > 0 && !input.force) {
        throw new AppError('Milestone has unfinished tasks', 409, true, undefined, {
          unfinishedTaskCount: unfinished.count,
        })
      }
    }
    state = input.state
  }

  db.prepare(
    `
    UPDATE milestones
    SET name = ?, target_date = ?, state = ?, updated_at = ?
    WHERE id = ?
  `,
  ).run(name, targetDate, state, now, milestoneId)

  const updated = db
    .prepare('SELECT * FROM milestones WHERE id = ?')
    .get(milestoneId) as MilestoneRow
  return mapRow(updated)
}

export function deleteMilestone(milestoneId: number): void {
  const current = db
    .prepare('SELECT id, project_id FROM milestones WHERE id = ?')
    .get(milestoneId) as { id: number; project_id: number } | undefined
  if (!current) {
    throw new AppError('Milestone not found', 404)
  }

  const project = db
    .prepare('SELECT archived_at FROM projects WHERE id = ?')
    .get(current.project_id) as { archived_at: string | null } | undefined
  if (project?.archived_at !== null) {
    throw new AppError('Cannot modify milestone in an archived project', 400)
  }

  // Foreign key constraint has ON DELETE SET NULL on tasks.milestone_id
  db.prepare('DELETE FROM milestones WHERE id = ?').run(milestoneId)
}
