export interface Project {
  id: number
  name: string
  key: string
  emoji: string
  overviewMarkdown: string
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
  emoji?: string
  overviewMarkdown?: string
}

export interface UpdateProjectInput {
  name?: string
  emoji?: string
  overviewMarkdown?: string
  archived?: boolean
}
