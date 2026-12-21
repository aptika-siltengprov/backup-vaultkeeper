import { RiCheckboxCircleLine, RiDatabase2Line, RiPulseLine, RiShieldLine } from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ProjectAvatar } from '@/features/projects'
import {
  formatBackupSummary,
  formatDependenciesSummary,
  formatTasksSummary,
  formatUptimeSummary,
} from '../lib/project-hub-formatters'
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
      <span className={configured ? 'text-foreground' : 'text-muted-foreground'}>
        {configured ? summary : `${summary} · Set up →`}
      </span>
    </button>
  )
}

export function ProjectCard({ project, actions }: ProjectCardProps) {
  const tasksSummary = formatTasksSummary(project.tasks)
  const backupSummary = formatBackupSummary(project.backup)
  const uptimeSummary = formatUptimeSummary(project.uptime)
  const dependenciesSummary = formatDependenciesSummary(project.dependencies)

  return (
    <Card className="flex flex-col justify-between">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => actions.onOpenDetail(project.id)}
            className="text-left group min-w-0 flex-1 flex items-center gap-2.5"
          >
            <ProjectAvatar name={project.name} logoPath={project.logoUrl} size="sm" />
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
        {(project.backup.overdue || project.backup.lastVerificationStatus === 'failed') && (
          <div className="flex flex-wrap gap-2">
            {project.backup.overdue && (
              <Badge variant="destructive" className="text-xs w-fit">
                Overdue Backup
              </Badge>
            )}
            {project.backup.lastVerificationStatus === 'failed' && (
              <Badge variant="destructive" className="text-xs w-fit">
                Verification Failed
              </Badge>
            )}
          </div>
        )}
        <StatusStrip
          icon={<RiPulseLine className="size-4 text-muted-foreground" />}
          label="Uptime"
          configured={project.uptime.configured}
          summary={uptimeSummary}
          onClick={() => actions.onOpenDetail(project.id, 'uptime')}
        />
        <StatusStrip
          icon={<RiShieldLine className="size-4 text-muted-foreground" />}
          label="Dependencies"
          configured={project.dependencies.configured}
          summary={dependenciesSummary}
          onClick={() => actions.onOpenDetail(project.id, 'dependencies')}
        />
      </CardContent>
    </Card>
  )
}
