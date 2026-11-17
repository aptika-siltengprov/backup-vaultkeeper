import { RiMoreLine, RiPushpinFill, RiPushpinLine } from '@remixicon/react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ProjectHubActions, ProjectHubSummaryItem } from '../types/project-hub'

interface ProjectRowActionsProps {
  project: ProjectHubSummaryItem
  actions: ProjectHubActions
  showPin?: boolean
}

export function ProjectRowActions({ project, actions, showPin = true }: ProjectRowActionsProps) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      {showPin && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={project.pinned ? `Unpin ${project.name}` : `Pin ${project.name}`}
          onClick={() => actions.onTogglePin(project)}
        >
          {project.pinned ? (
            <RiPushpinFill className="size-4 text-primary" />
          ) : (
            <RiPushpinLine className="size-4 text-muted-foreground" />
          )}
        </Button>
      )}
      <ProjectActionsMenu project={project} actions={actions} />
    </div>
  )
}

export function ProjectActionsMenu({ project, actions }: ProjectRowActionsProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Actions for ${project.name}`}
        >
          <RiMoreLine className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => actions.onTogglePin(project)}>
          {project.pinned ? 'Unpin' : 'Pin'}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => actions.onEdit(project)}>Edit</DropdownMenuItem>
        {project.backup.configured ? (
          <DropdownMenuItem onClick={() => actions.onTriggerBackup(project)}>
            Trigger Backup
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onClick={() => actions.onArchive(project)}>Archive</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => actions.onDelete(project)}
        >
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
