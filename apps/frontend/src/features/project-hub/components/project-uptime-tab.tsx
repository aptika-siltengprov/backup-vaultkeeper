import { fetchUptimeMonitors, fetchUptimeProject, UptimeProjectDetailPage } from '@/features/uptime'
import { useMemo, useState } from 'react'

interface ProjectUptimeTabProps {
  projectId: number
  isArchived?: boolean
  serviceModalOpen?: boolean
  onServiceModalOpenChange?: (open: boolean) => void
}

export function ProjectUptimeTab({
  projectId,
  isArchived = false,
  serviceModalOpen,
  onServiceModalOpenChange,
}: ProjectUptimeTabProps) {
  const [refreshKey, setRefreshKey] = useState(0)
  const projectPromise = useMemo(() => {
    void refreshKey
    return fetchUptimeProject(projectId)
  }, [projectId, refreshKey])
  const monitorsPromise = useMemo(() => {
    void refreshKey
    return fetchUptimeMonitors({ projectId })
  }, [projectId, refreshKey])

  return (
    <UptimeProjectDetailPage
      projectPromise={projectPromise}
      monitorsPromise={monitorsPromise}
      isArchived={isArchived}
      hideHeader
      serviceModalOpen={serviceModalOpen}
      onServiceModalOpenChange={onServiceModalOpenChange}
      onRefresh={() => setRefreshKey((k) => k + 1)}
    />
  )
}
