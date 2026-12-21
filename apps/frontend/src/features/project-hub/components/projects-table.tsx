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
import {
  formatBackupSummary,
  formatDependenciesSummary,
  formatTasksSummary,
  formatUptimeSummary,
} from '../lib/project-hub-formatters'
import { ProjectRowActions } from './project-actions-menu'
import type { ProjectHubActions, ProjectHubSummaryItem } from '../types/project-hub'

interface ProjectsTableProps {
  projects: ProjectHubSummaryItem[]
  actions: ProjectHubActions
}

export function ProjectsTable({ projects, actions }: ProjectsTableProps) {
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
            <TableHead>Dependencies</TableHead>
            <TableHead>Pin</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((project) => (
            <TableRow key={project.id}>
              <TableCell>
                <button
                  type="button"
                  onClick={() => actions.onOpenDetail(project.id)}
                  className="text-left hover:underline font-medium flex items-center gap-2"
                >
                  <span>{project.name}</span>
                  <Badge variant="outline" className="text-xs font-mono">
                    {project.key}
                  </Badge>
                </button>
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
              <TableCell>
                <button
                  type="button"
                  onClick={() => actions.onOpenDetail(project.id, 'tasks')}
                  className="text-xs hover:underline"
                >
                  {formatTasksSummary(project.tasks)}
                </button>
              </TableCell>
              <TableCell>
                <button
                  type="button"
                  onClick={() => actions.onOpenDetail(project.id, 'backups')}
                  className={
                    project.backup.configured
                      ? 'text-xs hover:underline'
                      : 'text-xs text-muted-foreground hover:underline'
                  }
                >
                  {formatBackupSummary(project.backup)}
                </button>
                {project.backup.lastVerificationStatus === 'failed' && (
                  <div className="mt-1">
                    <Badge variant="destructive" className="text-xs">
                      Verification Failed
                    </Badge>
                  </div>
                )}
              </TableCell>
              <TableCell>
                <button
                  type="button"
                  onClick={() => actions.onOpenDetail(project.id, 'uptime')}
                  className={
                    project.uptime.configured
                      ? 'text-xs hover:underline'
                      : 'text-xs text-muted-foreground hover:underline'
                  }
                >
                  {formatUptimeSummary(project.uptime)}
                </button>
              </TableCell>
              <TableCell>
                <button
                  type="button"
                  onClick={() => actions.onOpenDetail(project.id, 'dependencies')}
                  className={
                    project.dependencies.configured
                      ? 'text-xs hover:underline'
                      : 'text-xs text-muted-foreground hover:underline'
                  }
                >
                  {formatDependenciesSummary(project.dependencies)}
                </button>
              </TableCell>
              <TableCell>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={project.pinned ? `Unpin ${project.name}` : `Pin ${project.name}`}
                  onClick={() => void actions.onTogglePin(project)}
                >
                  {project.pinned ? (
                    <RiPushpinFill className="h-4 w-4 text-primary" />
                  ) : (
                    <RiPushpinLine className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end">
                  <ProjectRowActions project={project} actions={actions} showPin={false} />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
