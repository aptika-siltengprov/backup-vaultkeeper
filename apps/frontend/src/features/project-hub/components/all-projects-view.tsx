import { useMemo, useState } from 'react'
import { RiAddLine } from '@remixicon/react'
import { EmptyState, ErrorState } from '@/components/shared/placeholder-states'
import { Skeleton } from '@/components/ui/skeleton'
import { ProjectDeleteDialog, ProjectModal } from '@/features/projects'
import { usePageHeader } from '@/hooks/use-page-header'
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

  usePageHeader({
    title: 'Projects',
    description: 'Manage your projects, tasks, backups, and uptime monitors',
    action: {
      label: 'New project',
      icon: <RiAddLine className="size-4" />,
      onClick: openCreateModal,
    },
  })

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
      />

      {loading ? (
        <div className="flex flex-col gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 w-full rounded-xl" />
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
        <div className="flex flex-col gap-4">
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

      <ProjectDeleteDialog
        open={Boolean(deletingProject)}
        onOpenChange={(open) => {
          if (!open) setDeletingProject(null)
        }}
        projectName={deletingProject?.name ?? ''}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
