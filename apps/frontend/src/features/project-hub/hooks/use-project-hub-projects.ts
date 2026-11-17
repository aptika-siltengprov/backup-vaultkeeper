import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { deleteProject, getProject, updateProject, type Project } from '@/features/projects'
import { fetchProjectHubSummaries, pinProject, unpinProject } from '../api/project-hub-api'
import { notifyProjectHubChanged } from '../lib/project-hub-events'
import type { ProjectHubActions, ProjectHubSummaryItem } from '../types/project-hub'

export function useProjectHubProjects() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<ProjectHubSummaryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [deletingProject, setDeletingProject] = useState<ProjectHubSummaryItem | null>(null)

  const refreshProjects = useCallback(async () => {
    setError(null)
    try {
      const items = await fetchProjectHubSummaries()
      setProjects(items)
    } catch (err) {
      console.error('Failed to load project hub summaries', err)
      setError('Failed to load projects.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetchProjectHubSummaries()
      .then((items) => {
        if (active) setProjects(items)
      })
      .catch((err) => {
        console.error('Failed to load project hub summaries', err)
        if (active) setError('Failed to load projects.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const actions: ProjectHubActions = {
    onOpenDetail: (projectId, tab) => {
      void navigate({
        to: '/projects/$projectId' as never,
        params: { projectId: String(projectId) } as never,
        search: (tab ? { tab } : {}) as never,
      })
    },
    onTogglePin: async (project) => {
      const result = project.pinned ? await unpinProject(project.id) : await pinProject(project.id)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      toast.success(project.pinned ? `Unpinned ${project.name}` : `Pinned ${project.name}`)
      await refreshProjects()
      notifyProjectHubChanged()
    },
    onEdit: async (project) => {
      try {
        const full = await getProject(project.id)
        setEditingProject(full)
        setModalOpen(true)
      } catch {
        toast.error('Failed to load project details')
      }
    },
    onArchive: async (project) => {
      const result = await updateProject(project.id, { archived: true })
      if (!result.success) {
        toast.error(result.error ?? 'Failed to archive project')
        return
      }
      toast.success(`Archived ${project.name}`)
      await refreshProjects()
      notifyProjectHubChanged()
    },
    onDelete: (project) => {
      setDeletingProject(project)
    },
    onTriggerBackup: (project) => {
      void navigate({
        to: '/projects/$projectId' as never,
        params: { projectId: String(project.id) } as never,
        search: { tab: 'backups' } as never,
      })
    },
  }

  const handleConfirmDelete = async () => {
    if (!deletingProject) return
    const result = await deleteProject(deletingProject.id)
    if (!result.success) {
      toast.error(result.error ?? 'Failed to delete project')
      return
    }
    toast.success(`Deleted ${deletingProject.name}`)
    setDeletingProject(null)
    await refreshProjects()
    notifyProjectHubChanged()
  }

  const openCreateModal = () => {
    setEditingProject(null)
    setModalOpen(true)
  }

  const handleModalSuccess = () => {
    void refreshProjects()
    notifyProjectHubChanged()
  }

  return {
    projects,
    loading,
    error,
    modalOpen,
    setModalOpen,
    editingProject,
    deletingProject,
    setDeletingProject,
    actions,
    openCreateModal,
    handleModalSuccess,
    handleConfirmDelete,
  }
}
