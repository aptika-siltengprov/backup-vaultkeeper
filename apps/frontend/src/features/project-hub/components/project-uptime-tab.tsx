import { fetchUptimeMonitors, fetchUptimeProject, UptimeProjectDetailPage } from '@/features/uptime'
import { useMemo } from 'react'

interface ProjectUptimeTabProps {
  projectId: number
}

export function ProjectUptimeTab({ projectId }: ProjectUptimeTabProps) {
  const projectPromise = useMemo(() => fetchUptimeProject(projectId), [projectId])
  const monitorsPromise = useMemo(() => fetchUptimeMonitors({ projectId }), [projectId])

  return (
    <UptimeProjectDetailPage projectPromise={projectPromise} monitorsPromise={monitorsPromise} />
  )
}
