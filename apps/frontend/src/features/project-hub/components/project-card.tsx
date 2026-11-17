import { RiPushpinFill, RiPushpinLine } from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ProjectAvatar } from '@/features/projects'
import type { ProjectHubSummaryItem } from '../types/project-hub'
import { ProjectActionsMenu } from './project-actions-menu'

interface ProjectCardProps {
  project: ProjectHubSummaryItem
  onOpenDetail: (projectId: number, tab?: 'tasks' | 'backups' | 'uptime') => void
  onTogglePin: (project: ProjectHubSummaryItem) => void
  onEdit: (project: ProjectHubSummaryItem) => void
  onArchive: (project: ProjectHubSummaryItem) => void
  onDelete: (project: ProjectHubSummaryItem) => void
  onTriggerBackup: (project: ProjectHubSummaryItem) => void
}

const HEALTH_BADGE: Record<
  ProjectHubSummaryItem['uptime']['health'],
  { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }
> = {
  up: { label: 'Up', variant: 'default' },
  degraded: { label: 'Degraded', variant: 'secondary' },
  down: { label: 'Down', variant: 'destructive' },
  unknown: { label: 'Unknown', variant: 'outline' },
}

export function ProjectCard({
  project,
  onOpenDetail,
  onTogglePin,
  onEdit,
  onArchive,
  onDelete,
  onTriggerBackup,
}: ProjectCardProps) {
  const healthBadge = HEALTH_BADGE[project.uptime.health]

  return (
    <Card
      className="cursor-pointer transition-colors hover:border-primary/40"
      onClick={() => onOpenDetail(project.id)}
    >
      <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
        <div className="flex min-w-0 items-start gap-3">
          <ProjectAvatar name={project.name} logoPath={project.logoUrl} size="md" />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-semibold">{project.name}</span>
              <Badge variant="outline" className="font-mono text-xs">
                {project.key}
              </Badge>
              {project.tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="text-xs">
                  {tag}
                </Badge>
              ))}
            </div>
            {project.description && (
              <p className="line-clamp-1 text-sm text-muted-foreground">{project.description}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="icon"
            aria-label={
              project.pinned ? `Unpin project ${project.name}` : `Pin project ${project.name}`
            }
            onClick={() => onTogglePin(project)}
          >
            {project.pinned ? (
              <RiPushpinFill className="size-4 text-primary" />
            ) : (
              <RiPushpinLine className="size-4 text-muted-foreground" />
            )}
          </Button>
          <ProjectActionsMenu
            project={project}
            onTogglePin={onTogglePin}
            onEdit={onEdit}
            onArchive={onArchive}
            onDelete={onDelete}
            onTriggerBackup={onTriggerBackup}
          />
        </div>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-3">
        <button
          type="button"
          data-testid="strip-tasks"
          className="rounded-md border bg-muted/30 p-3 text-left transition-colors hover:bg-muted/60"
          onClick={(e) => {
            e.stopPropagation()
            onOpenDetail(project.id, 'tasks')
          }}
        >
          <div className="text-xs font-medium text-muted-foreground">Tasks</div>
          <div className="mt-1 text-sm">
            {project.tasks.activeCount} active · {project.tasks.inProgressCount} in progress
            {project.tasks.overdueCount > 0 && (
              <span className="ml-1 text-destructive">· {project.tasks.overdueCount} overdue</span>
            )}
          </div>
          {project.tasks.nextMilestone && (
            <div className="mt-0.5 truncate text-xs text-muted-foreground">
              Next: {project.tasks.nextMilestone.title}
            </div>
          )}
        </button>

        <button
          type="button"
          data-testid="strip-backups"
          className="rounded-md border bg-muted/30 p-3 text-left transition-colors hover:bg-muted/60"
          onClick={(e) => {
            e.stopPropagation()
            onOpenDetail(project.id, 'backups')
          }}
        >
          <div className="text-xs font-medium text-muted-foreground">Backup</div>
          {project.backup.configured ? (
            <div className="mt-1 text-sm">
              <span>{project.backup.lastJobStatus ?? 'No runs'}</span>
              {project.backup.defaultStorageTargetName && (
                <span className="text-muted-foreground">
                  {' '}
                  · {project.backup.defaultStorageTargetName}
                </span>
              )}
            </div>
          ) : (
            <div className="mt-1 text-sm text-muted-foreground">
              Not configured · <span className="underline">Set up</span>
            </div>
          )}
        </button>

        <button
          type="button"
          data-testid="strip-uptime"
          className="rounded-md border bg-muted/30 p-3 text-left transition-colors hover:bg-muted/60"
          onClick={(e) => {
            e.stopPropagation()
            onOpenDetail(project.id, 'uptime')
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Uptime</span>
            {project.uptime.configured && (
              <Badge variant={healthBadge.variant} className="text-[10px]">
                {healthBadge.label}
              </Badge>
            )}
          </div>
          {project.uptime.configured ? (
            <div className="mt-1 text-sm">
              {project.uptime.monitorsUp}/{project.uptime.monitorsTotal} up
              {project.uptime.openIncidents > 0 && (
                <span className="ml-1 text-destructive">· {project.uptime.openIncidents} open</span>
              )}
            </div>
          ) : (
            <div className="mt-1 text-sm text-muted-foreground">
              Not configured · <span className="underline">Set up</span>
            </div>
          )}
        </button>
      </CardContent>
    </Card>
  )
}
