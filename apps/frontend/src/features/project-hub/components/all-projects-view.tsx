import * as React from 'react'
import { useNavigate } from '@tanstack/react-router'
import { RiLayoutGridLine, RiTableLine } from '@remixicon/react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { triggerBackup } from '@/features/backup'
import {
  ProjectModal,
  archiveProject,
  deleteProject,
  getProject,
  type Project,
} from '@/features/projects'
import { fetchProjectHubSummaries, pinProject, unpinProject } from '../api/project-hub-api'
import { notifyProjectHubChanged } from '../lib/project-hub-events'
import { extractAvailableTags, filterAndSortProjects } from '../lib/project-hub-filters'
import type {
  ProjectHubDisplayStyle,
  ProjectHubSortOption,
  ProjectHubSummaryItem,
} from '../types/project-hub'
import { ProjectCard } from './project-card'
import { ProjectsTable } from './projects-table'

const DISPLAY_STYLE_STORAGE_KEY = 'project-hub:display-style'

function readStoredDisplayStyle(): ProjectHubDisplayStyle {
  if (typeof window === 'undefined') return 'card'
  const stored = window.localStorage.getItem(DISPLAY_STYLE_STORAGE_KEY)
  return stored === 'table' ? 'table' : 'card'
}

export function AllProjectsView() {
  const navigate = useNavigate()
  const [projects, setProjects] = React.useState<ProjectHubSummaryItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [displayStyle, setDisplayStyle] =
    React.useState<ProjectHubDisplayStyle>(readStoredDisplayStyle)
  const [search, setSearch] = React.useState('')
  const [tag, setTag] = React.useState('')
  const [sort, setSort] = React.useState<ProjectHubSortOption>('default')

  const [editingProject, setEditingProject] = React.useState<Project | null>(null)
  const [editModalOpen, setEditModalOpen] = React.useState(false)
  const [confirmAction, setConfirmAction] = React.useState<{
    type: 'archive' | 'delete'
    project: ProjectHubSummaryItem
  } | null>(null)

  const loadProjects = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await fetchProjectHubSummaries()
      setProjects(list)
    } catch {
      setError('Failed to load projects.')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    let active = true
    fetchProjectHubSummaries()
      .then((list) => {
        if (!active) return
        setProjects(list)
        setError(null)
      })
      .catch(() => {
        if (!active) return
        setError('Failed to load projects.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleDisplayStyleChange = (next: ProjectHubDisplayStyle) => {
    setDisplayStyle(next)
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DISPLAY_STYLE_STORAGE_KEY, next)
    }
  }

  const handleOpenDetail = (projectId: number, tab?: 'tasks' | 'backups' | 'uptime') => {
    void navigate({
      to: '/projects/$projectId',
      params: { projectId: String(projectId) },
      search: (tab ? { tab } : undefined) as never,
    })
  }

  const handleTogglePin = async (project: ProjectHubSummaryItem) => {
    try {
      if (project.pinned) {
        await unpinProject(project.id)
      } else {
        await pinProject(project.id)
      }
      notifyProjectHubChanged()
      await loadProjects()
    } catch {
      toast.error('Failed to update pin state')
    }
  }

  const handleEdit = async (project: ProjectHubSummaryItem) => {
    try {
      const details = await getProject(project.id)
      setEditingProject(details)
      setEditModalOpen(true)
    } catch {
      toast.error('Failed to load project details')
    }
  }

  const handleTriggerBackup = async (project: ProjectHubSummaryItem) => {
    try {
      const details = await getProject(project.id)
      if (!details.defaultStorageTargetId) {
        handleOpenDetail(project.id, 'backups')
        return
      }
      await triggerBackup(project.id, details.defaultStorageTargetId)
      toast.success(`Backup triggered for ${project.name}`)
      await loadProjects()
    } catch {
      toast.error('Failed to trigger backup')
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmAction) return
    const { type, project } = confirmAction
    try {
      if (type === 'archive') {
        await archiveProject(project.id)
        toast.success(`Archived ${project.name}`)
      } else {
        await deleteProject(project.id)
        toast.success(`Deleted ${project.name}`)
      }
      setConfirmAction(null)
      notifyProjectHubChanged()
      await loadProjects()
    } catch {
      toast.error(`Failed to ${type} project`)
    }
  }

  const availableTags = React.useMemo(() => extractAvailableTags(projects), [projects])
  const visibleProjects = React.useMemo(
    () => filterAndSortProjects(projects, { search, tag, sort }),
    [projects, search, tag, sort],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <Input
            placeholder="Search projects by name, key, or tag..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-xs"
          />
          <Select value={tag || '__all__'} onValueChange={(v) => setTag(v === '__all__' ? '' : v)}>
            <SelectTrigger className="w-[150px]" aria-label="Filter by tag">
              <SelectValue placeholder="All tags" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All tags</SelectItem>
              {availableTags.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => setSort(v as ProjectHubSortOption)}>
            <SelectTrigger className="w-[180px]" aria-label="Sort projects">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Pinned first</SelectItem>
              <SelectItem value="name">Name</SelectItem>
              <SelectItem value="updated">Recently updated</SelectItem>
              <SelectItem value="health">Health (worst first)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-1 rounded-md border p-0.5">
          <Button
            type="button"
            variant={displayStyle === 'card' ? 'secondary' : 'ghost'}
            size="sm"
            aria-label="Wide Card"
            onClick={() => handleDisplayStyleChange('card')}
          >
            <RiLayoutGridLine className="mr-1.5 size-4" />
            Card
          </Button>
          <Button
            type="button"
            variant={displayStyle === 'table' ? 'secondary' : 'ghost'}
            size="sm"
            aria-label="Table"
            onClick={() => handleDisplayStyleChange('table')}
          >
            <RiTableLine className="mr-1.5 size-4" />
            Table
          </Button>
        </div>
      </div>

      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}

      {!loading && error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-6 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void loadProjects()}>
            Retry
          </Button>
        </div>
      )}

      {!loading && !error && visibleProjects.length === 0 && (
        <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
          No projects found.
        </div>
      )}

      {!loading && !error && visibleProjects.length > 0 && displayStyle === 'card' && (
        <div className="space-y-3">
          {visibleProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onOpenDetail={handleOpenDetail}
              onTogglePin={handleTogglePin}
              onEdit={handleEdit}
              onArchive={(p) => setConfirmAction({ type: 'archive', project: p })}
              onDelete={(p) => setConfirmAction({ type: 'delete', project: p })}
              onTriggerBackup={handleTriggerBackup}
            />
          ))}
        </div>
      )}

      {!loading && !error && visibleProjects.length > 0 && displayStyle === 'table' && (
        <ProjectsTable
          projects={visibleProjects}
          onOpenDetail={handleOpenDetail}
          onTogglePin={handleTogglePin}
          onEdit={handleEdit}
          onArchive={(p) => setConfirmAction({ type: 'archive', project: p })}
          onDelete={(p) => setConfirmAction({ type: 'delete', project: p })}
          onTriggerBackup={handleTriggerBackup}
        />
      )}

      <ProjectModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        project={editingProject}
        onSuccess={() => {
          notifyProjectHubChanged()
          void loadProjects()
        }}
      />

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null)
        }}
        title={confirmAction?.type === 'delete' ? 'Delete Project' : 'Archive Project'}
        description={
          confirmAction?.type === 'delete'
            ? `Permanently delete ${confirmAction.project.name}? This cannot be undone.`
            : `Archive ${confirmAction?.project.name}?`
        }
        confirmText={confirmAction?.type === 'delete' ? 'Delete' : 'Archive'}
        onConfirm={handleConfirmAction}
      />
    </div>
  )
}
