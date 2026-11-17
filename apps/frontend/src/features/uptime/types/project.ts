import type { Project } from '@/features/projects'
import type { MonitorState } from './monitor.js'

export interface UptimeService {
  id: number
  projectId: number
  name: string
  slug?: string
  description: string | null
  createdAt: string
  updatedAt: string
  monitorsCount?: number
  healthState?: MonitorState
}

export interface UptimeProject {
  id: number
  name: string
  slug: string
  key?: string
  tags?: string[]
  avatarColor?: string | null
  logoUrl?: string | null
  description: string | null
  createdAt: string
  updatedAt: string
  healthState?: MonitorState
  services: UptimeService[]
  servicesCount?: number
  monitorsCount?: number
}

export interface RawUptimeServiceResponse {
  id: number
  project_id: number
  name: string
  slug?: string
  description: string | null
  created_at: string
  updated_at: string
  monitors_count?: number
  health_state?: MonitorState
}

export interface RawUptimeProjectResponse {
  id: number
  name: string
  slug: string
  key?: string
  tags?: string[]
  avatar_color?: string | null
  logo_url?: string | null
  description: string | null
  created_at: string
  updated_at: string
  health_state?: MonitorState
  services?: RawUptimeServiceResponse[]
  services_count?: number
  monitors_count?: number
}

export function mapUptimeServiceResponse(raw: RawUptimeServiceResponse): UptimeService {
  return {
    id: raw.id,
    projectId: raw.project_id,
    name: raw.name,
    slug: raw.slug,
    description: raw.description,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    monitorsCount: raw.monitors_count,
    healthState: raw.health_state,
  }
}

export function toSharedProject(project: UptimeProject): Project {
  return {
    id: project.id,
    name: project.name,
    key: project.key ?? '',
    emoji: '📦',
    tags: project.tags ?? [],
    logoPath: project.logoUrl ?? null,
    description: project.description ?? '',
    overviewMarkdown: '',
    url: null,
    hasTriggerToken: false,
    defaultStorageTargetId: null,
    backupSchedule: null,
    verificationSchedule: null,
    taskSeq: 0,
    archivedAt: null,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  }
}

export function mapUptimeProjectResponse(raw: RawUptimeProjectResponse): UptimeProject {
  const services = (raw.services || []).map(mapUptimeServiceResponse)
  const servicesCount =
    typeof raw.services_count === 'number'
      ? raw.services_count
      : services.length > 0
        ? services.length
        : undefined
  const monitorsCount =
    typeof raw.monitors_count === 'number'
      ? raw.monitors_count
      : services.length > 0
        ? services.reduce((acc, s) => acc + (s.monitorsCount ?? 0), 0)
        : undefined

  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    key: raw.key,
    tags: raw.tags,
    avatarColor: raw.avatar_color,
    logoUrl: raw.logo_url,
    description: raw.description,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    healthState: raw.health_state,
    services,
    servicesCount,
    monitorsCount,
  }
}
