import { ProjectAvatar } from '@/features/projects'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/shared/placeholder-states'
import { formatRelativeTime } from '@/lib/date'
import type { Project } from '../../types'
import { RiDeleteBinLine, RiRestartLine } from '@remixicon/react'

interface ArchivedProjectsTabProps {
  projects: Project[]
  busyProjectId: number | null
  onRestore: (project: Project) => void
  onRequestDelete: (project: Project) => void
}

export function ArchivedProjectsTab({
  projects,
  busyProjectId,
  onRestore,
  onRequestDelete,
}: ArchivedProjectsTabProps) {
  if (projects.length === 0) {
    return (
      <EmptyState message="No archived projects. Archived projects appear here and can be restored anytime." />
    )
  }

  return (
    <div className="divide-y rounded-xl border bg-card overflow-hidden">
      {projects.map((project) => {
        const isBusy = busyProjectId === project.id
        return (
          <div
            key={project.id}
            data-testid={`archived-project-${project.id}`}
            className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <ProjectAvatar
                  name={project.name}
                  logoPath={(project as { logoPath?: string | null }).logoPath ?? null}
                  size="sm"
                />
                <span className="font-medium text-foreground">{project.name}</span>
                <Badge variant="outline" className="font-mono text-xs">
                  {project.key}
                </Badge>
              </div>
              {project.archivedAt ? (
                <p className="text-xs text-muted-foreground">
                  Archived {formatRelativeTime(project.archivedAt)}
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onRestore(project)}
                disabled={isBusy}
              >
                <RiRestartLine className="size-4" />
                Restore
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => onRequestDelete(project)}
                disabled={isBusy}
              >
                <RiDeleteBinLine className="size-4" />
                Delete permanently
              </Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
