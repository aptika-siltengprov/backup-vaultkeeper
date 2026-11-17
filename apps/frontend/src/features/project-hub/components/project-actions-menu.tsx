import { RiMoreLine, RiPushpinLine, RiUnpinLine } from '@remixicon/react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ProjectHubSummaryItem } from '../types/project-hub'

interface ProjectActionsMenuProps {
  project: ProjectHubSummaryItem
  onTogglePin: (project: ProjectHubSummaryItem) => void
  onEdit: (project: ProjectHubSummaryItem) => void
  onArchive: (project: ProjectHubSummaryItem) => void
  onDelete: (project: ProjectHubSummaryItem) => void
  onTriggerBackup: (project: ProjectHubSummaryItem) => void
}

export function ProjectActionsMenu({
  project,
  onTogglePin,
  onEdit,
  onArchive,
  onDelete,
  onTriggerBackup,
}: ProjectActionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Actions for ${project.name}`}
          onClick={(e) => e.stopPropagation()}
        >
          <RiMoreLine className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onClick={() => onTogglePin(project)}>
          {project.pinned ? (
            <>
              <RiUnpinLine className="mr-2 size-4" />
              Unpin
            </>
          ) : (
            <>
              <RiPushpinLine className="mr-2 size-4" />
              Pin
            </>
          )}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onEdit(project)}>Edit</DropdownMenuItem>
        {project.backup.configured && (
          <DropdownMenuItem onClick={() => onTriggerBackup(project)}>
            Trigger Backup
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => onArchive(project)}>Archive</DropdownMenuItem>
        <DropdownMenuItem className="text-destructive" onClick={() => onDelete(project)}>
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
