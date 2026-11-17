import { RiCheckboxCircleLine, RiDatabase2Line, RiPulseLine } from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ProjectRowActions } from './project-actions-menu'
import type { ProjectHubActions, ProjectHubSummaryItem } from '../types/project-hub'

interface ProjectCardProps {
  project: ProjectHubSummaryItem
  actions: ProjectHubActions
}

function StatusStrip({
  icon,
  label,
  configured,
  summary,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  configured: boolean
  summary: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-xs hover:bg-muted/60 transition-colors"
    >
      <span className="flex items-center gap-2 font-medium text-foreground">
        {icon}
        {label}
      </span>
      <span className={configured ? 'text-muted-foreground' : 'text-amber-600 dark:text-amber-400'}>
        {summary}
      </span>
    </button>
  )
}

export function ProjectCard({ project, actions }: ProjectCardProps) {
  const tasksSummary =
    project.tasks.activeCount === 0
      ? 'No active tasks'
      : project.tasks.overdueCount > 0
        ? `${project.tasks.activeCount} active · ${project.tasks.overdueCount} overdue`
        : `${project.tasks.activeCount} active`

  const backupSummary = !project.backup.configured
    ? 'Not configured'
    : (project.backup.lastJobStatus ?? 'Configured')

  const uptimeSummary = !project.uptime.configured
    ? 'Not configured'
    : `${project.uptime.health} (${project.uptime.monitorsUp}/${project.uptime.monitorsTotal})`

  return (
    <Card className="flex flex-col justify-between">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => actions.onOpenDetail(project.id)}
            className="text-left group min-w-0 flex-1"
          >
            <div className="flex items-center gap-2">
              <span className="font-semibold text-base group-hover:underline truncate">
                {project.name}
              </span>
              <Badge variant="outline" className="text-xs font-mono shrink-0">
                {project.key}
              </Badge>
            </div>
            {project.description ? (
              <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                {project.description}
              </p>
            ) : null}
          </button>
          <ProjectRowActions project={project} actions={actions} />
        </div>
        {project.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1 pt-2">
            {project.tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="text-xs">
                {tag}
              </Badge>
            ))}
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-2 pt-0">
        <StatusStrip
          icon={<RiCheckboxCircleLine className="size-4 text-muted-foreground" />}
          label="Tasks"
          configured
          summary={tasksSummary}
          onClick={() => actions.onOpenDetail(project.id, 'tasks')}
        />
        <StatusStrip
          icon={<RiDatabase2Line className="size-4 text-muted-foreground" />}
          label="Backup"
          configured={project.backup.configured}
          summary={backupSummary}
          onClick={() => actions.onOpenDetail(project.id, 'backups')}
        />
        <StatusStrip
          icon={<RiPulseLine className="size-4 text-muted-foreground" />}
          label="Uptime"
          configured={project.uptime.configured}
          summary={uptimeSummary}
          onClick={() => actions.onOpenDetail(project.id, 'uptime')}
        />
      </CardContent>
    </Card>
  )
}
