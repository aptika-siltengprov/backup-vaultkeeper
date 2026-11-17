import { fetchUptimeMonitors, fetchUptimeProject, UptimeProjectDetailPage } from '@/features/uptime'
import { useMemo } from 'react'

interface ProjectUptimeTabProps {
  projectId: number
  isArchived?: boolean
}

export function ProjectUptimeTab({ projectId, isArchived = false }: ProjectUptimeTabProps) {
  const projectPromise = useMemo(() => fetchUptimeProject(projectId), [projectId])
  const monitorsPromise = useMemo(() => fetchUptimeMonitors({ projectId }), [projectId])

  return (
    <UptimeProjectDetailPage
      projectPromise={projectPromise}
      monitorsPromise={monitorsPromise}
      isArchived={isArchived}
      hideHeader
    />
  )
}
