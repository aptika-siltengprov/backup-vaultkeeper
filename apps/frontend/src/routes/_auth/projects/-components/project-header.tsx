import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmojiPicker } from '@/components/shared/emoji-picker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { deleteProject } from '@/services/delete-project'
import { updateProject } from '@/services/update-project'
import type { ProjectDetails } from '@/types'
import { RiArchiveLine, RiDeleteBinLine, RiMoreFill, RiRestartLine } from '@remixicon/react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'

interface ProjectHeaderProps {
  project: ProjectDetails
}

export function ProjectHeader({ project }: ProjectHeaderProps) {
  const router = useRouter()
  const navigate = useNavigate()
  const isArchived = project.archivedAt !== null

  const [editingName, setEditingName] = React.useState(false)
  const [nameDraft, setNameDraft] = React.useState(project.name)
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const [deleteError, setDeleteError] = React.useState<string | null>(null)
  const [restoring, setRestoring] = React.useState(false)
  const handleEmojiChange = async (emoji: string) => {
    if (isArchived || emoji === project.emoji) return
    const result = await updateProject(project.id, { emoji })
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success('Project icon updated')
    await router.invalidate()
  }

  const commitNameEdit = async () => {
    setEditingName(false)
    const trimmed = nameDraft.trim()
    if (!trimmed || trimmed === project.name) {
      setNameDraft(project.name)
      return
    }
    const result = await updateProject(project.id, { name: trimmed })
    if (!result.success) {
      toast.error(result.error)
      setNameDraft(project.name)
      return
    }
    toast.success('Project name updated')
    await router.invalidate()
  }

  const handleArchive = async () => {
    const result = await updateProject(project.id, { archived: true })
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(`Project "${project.name}" archived`)
    await router.invalidate()
  }

  const handleRestore = async () => {
    setRestoring(true)
    const result = await updateProject(project.id, { archived: false })
    setRestoring(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(`Project "${project.name}" restored`)
    await router.invalidate()
  }

  const handleDeleteConfirm = async () => {
    setDeleting(true)
    setDeleteError(null)
    const result = await deleteProject(project.id)
    setDeleting(false)
    if (!result.success) {
      setDeleteError(result.error)
      return
    }
    setDeleteDialogOpen(false)
    toast.success(`Project "${project.name}" permanently deleted`)
    await router.invalidate()
    await navigate({ to: '/' })
  }

  return (
    <div className="space-y-4">
      {isArchived ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs"
        >
          <span className="font-medium text-amber-800 dark:text-amber-300">
            This project is archived. Restore it to make changes.
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void handleRestore()}
            disabled={restoring}
          >
            <RiRestartLine />
            {restoring ? 'Restoring...' : 'Restore'}
          </Button>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <EmojiPicker
            value={project.emoji}
            onChange={(emoji) => void handleEmojiChange(emoji)}
            disabled={isArchived}
            ariaLabel="Edit project emoji"
          />

          <div className="flex min-w-0 items-center gap-2.5">
            {editingName && !isArchived ? (
              <Input
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => void commitNameEdit()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void commitNameEdit()
                  } else if (e.key === 'Escape') {
                    setNameDraft(project.name)
                    setEditingName(false)
                  }
                }}
                aria-label="Edit project name"
                className="h-8 text-lg font-bold tracking-tight"
                autoFocus
                maxLength={100}
              />
            ) : isArchived ? (
              <span className="truncate text-xl font-bold tracking-tight">{project.name}</span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setNameDraft(project.name)
                  setEditingName(true)
                }}
                className="truncate text-left text-xl font-bold tracking-tight hover:bg-accent/60 px-1.5 py-0.5 -mx-1.5 transition-colors"
                title="Click to rename project"
              >
                {project.name}
              </button>
            )}

            <Badge variant="outline" className="font-mono shrink-0">
              {project.key}
            </Badge>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label="Project actions">
              <RiMoreFill />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {!isArchived ? (
              <>
                <DropdownMenuItem onClick={() => void handleArchive()}>
                  <RiArchiveLine />
                  Archive project
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            ) : null}
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                setDeleteError(null)
                setDeleteDialogOpen(true)
              }}
            >
              <RiDeleteBinLine />
              Delete project
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete project permanently?"
        description={`This will permanently delete "${project.name}" (${project.key}) and all of its tasks, subtasks, and milestones. This action cannot be undone.`}
        confirmText="Delete project"
        onConfirm={() => void handleDeleteConfirm()}
        loading={deleting}
        error={deleteError}
      />
    </div>
  )
}
