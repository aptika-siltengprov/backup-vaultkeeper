export interface Project {
  id: number
  name: string
  key: string
  emoji: string
  description: string | null
  overviewMarkdown: string
  logoPath: string | null
  url: string | null
  hasTriggerToken: boolean
  defaultStorageTargetId: number | null
  backupSchedule: string | null
  verificationSchedule: string | null
  tags: string[]
  taskSeq: number
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ProjectDetails extends Project {
  activeTaskCount: number
  archivedTaskCount: number
}

export interface CreateProjectInput {
  name: string
  key: string
  description?: string | null
  overviewMarkdown?: string
  tags?: string[]
  logo?: File | null
}

export interface UpdateProjectInput {
  name?: string
  description?: string | null
  overviewMarkdown?: string
  tags?: string[]
  archived?: boolean
  clearLogo?: boolean
  logo?: File | null
}
