import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/placeholder-states'
import { Skeleton } from '@/components/ui/skeleton'
import { ProjectModal } from '@/features/projects'
import { useProjectHubProjects } from '../hooks/use-project-hub-projects'
import { extractAvailableTags, filterAndSortProjects } from '../lib/project-hub-filters'
import type { ProjectHubDisplayStyle, ProjectHubSortOption } from '../types/project-hub'
import { ProjectCard } from './project-card'
import { ProjectHubToolbar } from './project-hub-toolbar'
import { ProjectsTable } from './projects-table'

const DISPLAY_STYLE_STORAGE_KEY = 'project-hub:display-style'

function readStoredDisplayStyle(): ProjectHubDisplayStyle {
  try {
    return localStorage.getItem(DISPLAY_STYLE_STORAGE_KEY) === 'table' ? 'table' : 'card'
  } catch {
    return 'card'
  }
}

export function AllProjectsView() {
  const {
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
  } = useProjectHubProjects()

  const [search, setSearch] = useState('')
  const [selectedTag, setSelectedTag] = useState('all')
  const [sortBy, setSortBy] = useState<ProjectHubSortOption>('default')
  const [displayStyle, setDisplayStyle] = useState<ProjectHubDisplayStyle>(readStoredDisplayStyle)

  const handleDisplayStyleChange = (style: ProjectHubDisplayStyle) => {
    setDisplayStyle(style)
    try {
      localStorage.setItem(DISPLAY_STYLE_STORAGE_KEY, style)
    } catch {
      // ignore storage errors
    }
  }

  const availableTags = useMemo(() => extractAvailableTags(projects), [projects])
  const visibleProjects = useMemo(
    () => filterAndSortProjects(projects, { search, tag: selectedTag, sort: sortBy }),
    [projects, search, selectedTag, sortBy],
  )

  return (
    <div className="space-y-6">
      <ProjectHubToolbar
        search={search}
        onSearchChange={setSearch}
        selectedTag={selectedTag}
        onSelectedTagChange={setSelectedTag}
        availableTags={availableTags}
        sortBy={sortBy}
        onSortByChange={setSortBy}
        displayStyle={displayStyle}
        onDisplayStyleChange={handleDisplayStyleChange}
        onNewProject={openCreateModal}
      />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-52 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : visibleProjects.length === 0 ? (
        <EmptyState
          message={
            projects.length === 0
              ? 'No projects yet. Create one to get started.'
              : 'No projects match your current filters.'
          }
        />
      ) : displayStyle === 'table' ? (
        <ProjectsTable projects={visibleProjects} actions={actions} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleProjects.map((project) => (
            <ProjectCard key={project.id} project={project} actions={actions} />
          ))}
        </div>
      )}

      <ProjectModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        project={editingProject}
        onSuccess={handleModalSuccess}
      />

      <ConfirmDialog
        open={Boolean(deletingProject)}
        onOpenChange={(open) => {
          if (!open) setDeletingProject(null)
        }}
        title="Delete project"
        description={
          deletingProject
            ? `Are you sure you want to delete "${deletingProject.name}"? This action cannot be undone.`
            : ''
        }
        confirmText="Delete"
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
