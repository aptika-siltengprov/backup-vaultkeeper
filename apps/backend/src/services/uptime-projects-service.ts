import { db } from '../db.js'
import { AppError } from '../utils/app-error.js'
import type {
  CreateProjectInput,
  UpdateProjectInput,
  CreateServiceInput,
  UpdateServiceInput,
  ProjectRecord,
  ServiceRecord,
  MonitorState,
} from '../types/uptime-schemas.js'

// Precedence order: DOWN > UNKNOWN > DEGRADED > UP
const PRECEDENCE_RANK: Record<MonitorState, number> = {
  DOWN: 4,
  UNKNOWN: 3,
  DEGRADED: 2,
  UP: 1,
  PAUSED: 0,
}

export function computeAggregateHealth(states: MonitorState[]): MonitorState {
  if (states.length === 0) return 'UNKNOWN'

  let worst: MonitorState = 'UP'
  let highestRank = 0

  for (const s of states) {
    if (s === 'PAUSED') continue
    const rank = PRECEDENCE_RANK[s] ?? 0
    if (rank > highestRank) {
      highestRank = rank
      worst = s
    }
  }

  if (highestRank === 0) return 'UNKNOWN'
  return worst
}

export function computeHealthForEntity(
  column: 'service_id' | 'project_id',
  id: number,
): MonitorState {
  const rows = db
    .prepare(
      `
      SELECT state FROM uptime_monitors
      WHERE ${column} = ? AND critical = 1 AND state != 'PAUSED'
    `,
    )
    .all(id) as Array<{ state: MonitorState }>

  return computeAggregateHealth(rows.map((r) => r.state))
}

export function computeServiceHealth(serviceId: number): MonitorState {
  return computeHealthForEntity('service_id', serviceId)
}

export function computeProjectHealth(projectId: number): MonitorState {
  return computeHealthForEntity('project_id', projectId)
}

// -----------------------------------------------------------------------------
// Projects CRUD
// -----------------------------------------------------------------------------

export function listProjects(): ProjectRecord[] {
  const projects = db
    .prepare(
      `
      SELECT
        p.id,
        p.name,
        p.slug,
        p.description,
        p.created_at,
        p.updated_at,
        (SELECT COUNT(*) FROM uptime_services s WHERE s.project_id = p.id) AS services_count,
        (SELECT COUNT(*) FROM uptime_monitors m WHERE m.project_id = p.id) AS monitors_count
      FROM uptime_projects p
      ORDER BY p.name ASC
    `,
    )
    .all() as Array<{
    id: number
    name: string
    slug: string
    description: string | null
    created_at: string
    updated_at: string
    services_count: number
    monitors_count: number
  }>

  return projects.map((proj) => ({
    ...proj,
    health_state: computeProjectHealth(proj.id),
  }))
}

export function getProjectById(projectId: number): ProjectRecord {
  const proj = db
    .prepare(
      `
      SELECT id, name, slug, description, created_at, updated_at
      FROM uptime_projects
      WHERE id = ?
    `,
    )
    .get(projectId) as
    | {
        id: number
        name: string
        slug: string
        description: string | null
        created_at: string
        updated_at: string
      }
    | undefined

  if (!proj) {
    throw new AppError('Project not found', 404)
  }

  const services = db
    .prepare(
      `
      SELECT id, project_id, name, description, created_at, updated_at
      FROM uptime_services
      WHERE project_id = ?
      ORDER BY name ASC
    `,
    )
    .all(projectId) as Array<{
    id: number
    project_id: number
    name: string
    description: string | null
    created_at: string
    updated_at: string
  }>

  const servicesWithHealth: ServiceRecord[] = services.map((s) => ({
    ...s,
    health_state: computeServiceHealth(s.id),
  }))

  const monitorsCountRow = db
    .prepare('SELECT COUNT(*) AS count FROM uptime_monitors WHERE project_id = ?')
    .get(projectId) as { count: number }

  return {
    ...proj,
    health_state: computeProjectHealth(proj.id),
    services: servicesWithHealth,
    services_count: servicesWithHealth.length,
    monitors_count: monitorsCountRow.count,
  }
}
export function createProject(data: CreateProjectInput): ProjectRecord {
  const existing = db.prepare('SELECT id FROM uptime_projects WHERE slug = ?').get(data.slug)
  if (existing) {
    throw new AppError('A project with this slug already exists', 400, true, {
      slug: ['A project with this slug already exists'],
    })
  }

  const now = new Date().toISOString()
  const result = db
    .prepare(
      `
      INSERT INTO uptime_projects (name, slug, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `,
    )
    .run(data.name, data.slug, data.description ?? null, now, now)

  return getProjectById(Number(result.lastInsertRowid))
}

export function updateProject(projectId: number, data: UpdateProjectInput): ProjectRecord {
  const proj = db.prepare('SELECT id, slug FROM uptime_projects WHERE id = ?').get(projectId) as
    { id: number; slug: string } | undefined

  if (!proj) {
    throw new AppError('Project not found', 404)
  }

  if (data.slug && data.slug !== proj.slug) {
    const existing = db
      .prepare('SELECT id FROM uptime_projects WHERE slug = ? AND id != ?')
      .get(data.slug, projectId)
    if (existing) {
      throw new AppError('A project with this slug already exists', 400, true, {
        slug: ['A project with this slug already exists'],
      })
    }
  }

  const updates: string[] = []
  const values: unknown[] = []

  if (data.name !== undefined) {
    updates.push('name = ?')
    values.push(data.name)
  }
  if (data.slug !== undefined) {
    updates.push('slug = ?')
    values.push(data.slug)
  }
  if (data.description !== undefined) {
    updates.push('description = ?')
    values.push(data.description)
  }

  const now = new Date().toISOString()
  updates.push('updated_at = ?')
  values.push(now)
  values.push(projectId)

  db.prepare(`UPDATE uptime_projects SET ${updates.join(', ')} WHERE id = ?`).run(...values)

  return getProjectById(projectId)
}

export function deleteProject(projectId: number): void {
  const proj = db.prepare('SELECT id FROM uptime_projects WHERE id = ?').get(projectId)
  if (!proj) {
    throw new AppError('Project not found', 404)
  }

  // SQLite PRAGMA foreign_keys = ON; will cascade delete child services, monitors, etc.
  db.prepare('DELETE FROM uptime_projects WHERE id = ?').run(projectId)
}

// -----------------------------------------------------------------------------
// Services CRUD
// -----------------------------------------------------------------------------

export function getServiceById(serviceId: number): ServiceRecord {
  const service = db
    .prepare(
      `
      SELECT id, project_id, name, description, created_at, updated_at
      FROM uptime_services
      WHERE id = ?
    `,
    )
    .get(serviceId) as
    | {
        id: number
        project_id: number
        name: string
        description: string | null
        created_at: string
        updated_at: string
      }
    | undefined

  if (!service) {
    throw new AppError('Service not found', 404)
  }

  return {
    ...service,
    health_state: computeServiceHealth(service.id),
  }
}

export function createService(projectId: number, data: CreateServiceInput): ServiceRecord {
  const proj = db.prepare('SELECT id FROM uptime_projects WHERE id = ?').get(projectId)
  if (!proj) {
    throw new AppError('Project not found', 404)
  }

  const now = new Date().toISOString()
  const result = db
    .prepare(
      `
      INSERT INTO uptime_services (project_id, name, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `,
    )
    .run(projectId, data.name, data.description ?? null, now, now)

  return getServiceById(Number(result.lastInsertRowid))
}

export function updateService(serviceId: number, data: UpdateServiceInput): ServiceRecord {
  const service = db.prepare('SELECT id FROM uptime_services WHERE id = ?').get(serviceId)
  if (!service) {
    throw new AppError('Service not found', 404)
  }

  const updates: string[] = []
  const values: unknown[] = []

  if (data.name !== undefined) {
    updates.push('name = ?')
    values.push(data.name)
  }
  if (data.description !== undefined) {
    updates.push('description = ?')
    values.push(data.description)
  }

  const now = new Date().toISOString()
  updates.push('updated_at = ?')
  values.push(now)
  values.push(serviceId)

  db.prepare(`UPDATE uptime_services SET ${updates.join(', ')} WHERE id = ?`).run(...values)

  return getServiceById(serviceId)
}

export function deleteService(serviceId: number): void {
  const service = db.prepare('SELECT id FROM uptime_services WHERE id = ?').get(serviceId)
  if (!service) {
    throw new AppError('Service not found', 404)
  }

  db.prepare('DELETE FROM uptime_services WHERE id = ?').run(serviceId)
}
