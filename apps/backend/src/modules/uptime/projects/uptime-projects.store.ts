import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import type {
  CreateServiceInput,
  UpdateServiceInput,
  ProjectRecord,
  ServiceRecord,
} from '../schemas/projects.schemas.js'
import type { MonitorState } from '../schemas/monitors.schemas.js'
import { computeAggregateHealth } from './uptime-projects.domain.js'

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

function getProjectTags(projectId: number): string[] {
  const rows = db
    .prepare(
      `
      SELECT t.name
      FROM tags t
      JOIN project_tags pt ON pt.tag_id = t.id
      WHERE pt.project_id = ?
      ORDER BY t.name ASC
    `,
    )
    .all(projectId) as Array<{ name: string }>
  return rows.map((r) => r.name)
}

function getProjectServices(projectId: number): ServiceRecord[] {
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

  return services.map((s) => ({
    ...s,
    health_state: computeServiceHealth(s.id),
  }))
}

export function assertProjectModifiable(projectId: number): void {
  const proj = db.prepare('SELECT id, archived_at FROM projects WHERE id = ?').get(projectId) as
    { id: number; archived_at: string | null } | undefined
  if (!proj) {
    throw new AppError('Project not found', 404)
  }
  if (proj.archived_at !== null) {
    throw new AppError('Cannot modify an archived project until it is restored', 400)
  }
}

// -----------------------------------------------------------------------------
// Projects (read-only view of active shared projects)
// -----------------------------------------------------------------------------

export function listProjects(): ProjectRecord[] {
  const projects = db
    .prepare(
      `
      SELECT
        p.id,
        p.name,
        p.key,
        p.description,
        p.logo_path,
        p.created_at,
        p.updated_at,
        (SELECT COUNT(*) FROM uptime_services s WHERE s.project_id = p.id) AS services_count,
        (SELECT COUNT(*) FROM uptime_monitors m WHERE m.project_id = p.id) AS monitors_count
      FROM projects p
      WHERE p.archived_at IS NULL
      ORDER BY p.name ASC
    `,
    )
    .all() as Array<{
    id: number
    name: string
    key: string
    description: string | null
    logo_path: string | null
    created_at: string
    updated_at: string
    services_count: number
    monitors_count: number
  }>

  return projects.map(({ logo_path, ...proj }) => ({
    ...proj,
    logo_url: logo_path ? `/api/projects/${proj.id}/logo` : null,
    tags: getProjectTags(proj.id),
    services: getProjectServices(proj.id),
    health_state: computeProjectHealth(proj.id),
  }))
}

export function getProjectById(projectId: number): ProjectRecord {
  const proj = db
    .prepare(
      `
      SELECT id, name, key, description, logo_path, created_at, updated_at
      FROM projects
      WHERE id = ? AND archived_at IS NULL
    `,
    )
    .get(projectId) as
    | {
        id: number
        name: string
        key: string
        description: string | null
        logo_path: string | null
        created_at: string
        updated_at: string
      }
    | undefined

  if (!proj) {
    throw new AppError('Project not found', 404)
  }

  const services = getProjectServices(projectId)
  const monitorsCountRow = db
    .prepare('SELECT COUNT(*) AS count FROM uptime_monitors WHERE project_id = ?')
    .get(projectId) as { count: number }

  const { logo_path, ...rest } = proj
  return {
    ...rest,
    logo_url: logo_path ? `/api/projects/${proj.id}/logo` : null,
    tags: getProjectTags(proj.id),
    health_state: computeProjectHealth(proj.id),
    services,
    services_count: services.length,
    monitors_count: monitorsCountRow.count,
  }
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
  assertProjectModifiable(projectId)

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
  const service = db
    .prepare('SELECT id, project_id FROM uptime_services WHERE id = ?')
    .get(serviceId) as { id: number; project_id: number } | undefined
  if (!service) {
    throw new AppError('Service not found', 404)
  }

  assertProjectModifiable(service.project_id)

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
  const service = db
    .prepare('SELECT id, project_id FROM uptime_services WHERE id = ?')
    .get(serviceId) as { id: number; project_id: number } | undefined
  if (!service) {
    throw new AppError('Service not found', 404)
  }

  assertProjectModifiable(service.project_id)

  db.prepare('DELETE FROM uptime_services WHERE id = ?').run(serviceId)
}

export function clearPendingQueueForProject(projectId: number): void {
  db.prepare(
    `DELETE FROM uptime_check_queue WHERE status = 'pending' AND monitor_id IN (SELECT id FROM uptime_monitors WHERE project_id = ?)`,
  ).run(projectId)
}
