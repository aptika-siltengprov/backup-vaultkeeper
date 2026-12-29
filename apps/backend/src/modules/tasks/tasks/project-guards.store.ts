import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import type { ProjectMetaRow } from './tasks.domain.js'

export function getProjectMeta(projectId: number): ProjectMetaRow {
  const row = db
    .prepare('SELECT id, name, key, emoji, archived_at FROM projects WHERE id = ?')
    .get(projectId) as ProjectMetaRow | undefined
  if (!row) {
    throw new AppError('Project not found', 404)
  }
  return row
}

export function assertProjectNotArchived(project: ProjectMetaRow, message: string): void {
  if (project.archived_at !== null) {
    throw new AppError(message, 400)
  }
}
