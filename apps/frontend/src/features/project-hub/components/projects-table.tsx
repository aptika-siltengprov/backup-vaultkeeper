import { RiPushpinFill, RiPushpinLine } from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ProjectAvatar } from '@/features/projects'
import type { ProjectHubSummaryItem } from '../types/project-hub'
import { ProjectActionsMenu } from './project-actions-menu'

interface ProjectsTableProps {
  projects: ProjectHubSummaryItem[]
  onOpenDetail: (projectId: number, tab?: 'tasks' | 'backups' | 'uptime') => void
  onTogglePin: (project: ProjectHubSummaryItem) => void
  onEdit: (project: ProjectHubSummaryItem) => void
  onArchive: (project: ProjectHubSummaryItem) => void
  onDelete: (project: ProjectHubSummaryItem) => void
  onTriggerBackup: (project: ProjectHubSummaryItem) => void
}

export function ProjectsTable({
  projects,
  onOpenDetail,
  onTogglePin,
  onEdit,
  onArchive,
  onDelete,
  onTriggerBackup,
}: ProjectsTableProps) {
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Project</TableHead>
            <TableHead>Tags</TableHead>
            <TableHead>Tasks</TableHead>
            <TableHead>Backup</TableHead>
            <TableHead>Uptime</TableHead>
            <TableHead className="w-12 text-center">Pin</TableHead>
            <TableHead className="w-12 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((project) => (
            <TableRow
              key={project.id}
              className="cursor-pointer"
              onClick={() => onOpenDetail(project.id)}
            >
              <TableCell>
                <div className="flex items-center gap-2">
                  <ProjectAvatar name={project.name} logoPath={project.logoUrl} size="xs" />
                  <span className="font-medium">{project.name}</span>
                  <Badge variant="outline" className="font-mono text-xs">
                    {project.key}
                  </Badge>
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {project.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell
                className="hover:underline"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpenDetail(project.id, 'tasks')
                }}
              >
                {project.tasks.activeCount} active
                {project.tasks.overdueCount > 0 && (
                  <span className="ml-1 text-destructive">
                    ({project.tasks.overdueCount} overdue)
                  </span>
                )}
              </TableCell>
              <TableCell
                className="hover:underline"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpenDetail(project.id, 'backups')
                }}
              >
                {project.backup.configured ? (
                  <span>{project.backup.lastJobStatus ?? 'No runs'}</span>
                ) : (
                  <span className="text-muted-foreground">Not configured</span>
                )}
              </TableCell>
              <TableCell
                className="hover:underline"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpenDetail(project.id, 'uptime')
                }}
              >
                {project.uptime.configured ? (
                  <span>
                    {project.uptime.monitorsUp}/{project.uptime.monitorsTotal} up
                  </span>
                ) : (
                  <span className="text-muted-foreground">Not configured</span>
                )}
              </TableCell>
              <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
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
              </TableCell>
              <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                <ProjectActionsMenu
                  project={project}
                  onTogglePin={onTogglePin}
                  onEdit={onEdit}
                  onArchive={onArchive}
                  onDelete={onDelete}
                  onTriggerBackup={onTriggerBackup}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
