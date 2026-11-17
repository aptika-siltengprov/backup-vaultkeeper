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
    try {
      if (nextPinned) {
        await pinProject(project.id)
      } else {
        await unpinProject(project.id)
      }
      notifyProjectHubChanged()
    } catch {
      setPinned(!nextPinned)
      toast.error('Failed to update pin')
    }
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
  }

  return {
    pinned,
    resolvedSummary,
    handleTogglePin,
    handleSaveOverview,
  }
}
