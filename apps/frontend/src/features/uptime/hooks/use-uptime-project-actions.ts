import { useCallback, useState } from 'react'
import { toast } from 'sonner'

import { archiveProject } from '@/features/projects'

import { deleteUptimeProject } from '../api/uptime-projects-api.js'

interface UseUptimeProjectActionsOptions {
  onArchived?: () => void
  onDeleted?: () => void
}

export function useUptimeProjectActions({
  onArchived,
  onDeleted,
}: UseUptimeProjectActionsOptions = {}) {
  const [isDeleting, setIsDeleting] = useState(false)

  const handleArchive = useCallback(
    async (projectId: number) => {
      try {
        const res = await archiveProject(projectId)
        if (!res.success) {
          toast.error(res.error ?? 'Failed to archive project')
          return false
        }
        toast.success('Project archived')
        onArchived?.()
        return true
      } catch {
        toast.error('Failed to archive project')
        return false
      }
    },
    [onArchived],
  )

  const handleDelete = useCallback(
    async (projectId: number) => {
      setIsDeleting(true)
      try {
        const res = await deleteUptimeProject(projectId)
        if (!res.success) {
          toast.error(res.error ?? 'Failed to delete project')
          return false
        }
        toast.success('Project deleted')
        onDeleted?.()
        return true
      } catch {
        toast.error('Failed to delete project')
        return false
      } finally {
        setIsDeleting(false)
      }
    },
    [onDeleted],
  )

  return { isDeleting, handleArchive, handleDelete }
}
