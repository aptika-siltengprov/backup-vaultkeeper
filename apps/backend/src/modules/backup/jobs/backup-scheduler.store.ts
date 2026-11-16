import { db } from '../../../db.js'

export interface SchedulableProject {
  id: number
  name: string
  key: string
  url: string | null
  trigger_token_encrypted: string | null
  backup_schedule: string | null
  default_storage_target_id: number | null
  verification_schedule: string | null
}

export function listSchedulableProjects(): SchedulableProject[] {
  return db
    .prepare(
      `
      SELECT id, name, key, url, trigger_token_encrypted, backup_schedule,
             default_storage_target_id, verification_schedule
      FROM projects
      WHERE archived_at IS NULL
        AND (backup_schedule IS NOT NULL OR verification_schedule IS NOT NULL)
    `,
    )
    .all() as SchedulableProject[]
}
