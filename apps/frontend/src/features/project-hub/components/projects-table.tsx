import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
                  {project.tasks.activeCount === 0
                    ? 'No active tasks'
                    : `${project.tasks.activeCount} active`}
                </button>
              </TableCell>
              <TableCell>
                <button
                  type="button"
                  onClick={() => actions.onOpenDetail(project.id, 'backups')}
                  className={
                    project.backup.configured
                      ? 'text-xs hover:underline'
                      : 'text-xs text-amber-600 dark:text-amber-400 hover:underline'
                  }
                >
                  {!project.backup.configured
                    ? 'Not configured'
                    : (project.backup.lastJobStatus ?? 'Configured')}
                </button>
              </TableCell>
              <TableCell>
                <button
                  type="button"
                  onClick={() => actions.onOpenDetail(project.id, 'uptime')}
                  className={
                    project.uptime.configured
                      ? 'text-xs hover:underline'
                      : 'text-xs text-amber-600 dark:text-amber-400 hover:underline'
                  }
                >
                  {!project.uptime.configured
                    ? 'Not configured'
                    : `${project.uptime.health} (${project.uptime.monitorsUp}/${project.uptime.monitorsTotal})`}
                </button>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end">
                  <ProjectRowActions project={project} actions={actions} />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
