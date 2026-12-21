import { updateProject, type ProjectDetails } from '@/features/tasks'
import { useState } from 'react'
import { toast } from 'sonner'
import { pinProject, unpinProject } from '../api/project-hub-api'
import { notifyProjectHubChanged } from '../lib/project-hub-events'
import type { ProjectHubSummaryItem } from '../types/project-hub'

export function useProjectHubDetail(
  project: ProjectDetails,
  summary?: ProjectHubSummaryItem,
  onOverviewSaved?: () => Promise<void> | void,
) {
  const [pinned, setPinned] = useState(summary?.pinned ?? false)

  const handleTogglePin = async () => {
    const nextPinned = !pinned
    setPinned(nextPinned)
    const result = nextPinned ? await pinProject(project.id) : await unpinProject(project.id)
    if (!result.success) {
      setPinned(!nextPinned)
      toast.error(result.error)
      return
    }
    notifyProjectHubChanged()
  }

  const handleSaveOverview = async (overviewMarkdown: string) => {
    const result = await updateProject(project.id, { overviewMarkdown })
    if (!result.success) {
      toast.error(result.error)
      return false
    }
    toast.success('Overview saved')
    if (onOverviewSaved) {
      await onOverviewSaved()
    }
    return true
  }

  const resolvedSummary: ProjectHubSummaryItem = summary ?? {
    id: project.id,
    name: project.name,
    key: project.key,
    description: null,
    logoUrl: null,
    tags: [],
    updatedAt: project.updatedAt,
    pinned,
    pinnedAt: null,
    tasks: {
      activeCount: project.activeTaskCount,
      overdueCount: 0,
      inProgressCount: 0,
      nextMilestone: null,
    },
    backup: {
      configured: false,
      lastJobStatus: null,
      lastJobAt: null,
      nextScheduleRun: null,
      defaultStorageTargetName: null,
    },
    uptime: {
      configured: false,
      health: 'unknown',
      monitorsUp: 0,
      monitorsTotal: 0,
      openIncidents: 0,
    },
    dependencies: {
      configured: false,
      targetCount: 0,
      outdatedMajor: 0,
      outdatedMinor: 0,
      outdatedPatch: 0,
      vulnCritical: 0,
      vulnHigh: 0,
      vulnMedium: 0,
      vulnLow: 0,
      vulnUnknown: 0,
      lastScanStatus: null,
      lastScanAt: null,
    },
  }

  return {
    pinned,
    resolvedSummary,
    handleTogglePin,
    handleSaveOverview,
  }
}
