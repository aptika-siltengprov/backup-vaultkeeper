import { ProjectAvatar, ProjectDeleteDialog, ProjectModal, type Project } from '@/features/projects'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { deleteProject, updateProject } from '../../api/projects-api'
import type { ProjectDetails } from '../../types/project'
import { RiArchiveLine, RiDeleteBinLine, RiEditLine, RiRestartLine } from '@remixicon/react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'

interface ProjectHeaderProps {
  project: ProjectDetails
  hideActions?: boolean
}

export function ProjectHeader({ project, hideActions = false }: ProjectHeaderProps) {
  const router = useRouter()
  const navigate = useNavigate()
  const isArchived = project.archivedAt !== null

  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(project.name)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [restoring, setRestoring] = useState(false)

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
    const result = await deleteProject(project.id)
    setDeleting(false)
    if (!result.success) {
      toast.error(result.error)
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
          className="flex flex-wrap items-center justify-between gap-3 border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs rounded-md"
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
          <ProjectAvatar
            name={project.name}
            logoPath={(project as { logoPath?: string | null }).logoPath ?? null}
            size="lg"
          />

          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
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
            {(project as { tags?: string[] }).tags?.map((tag) => (
              <Badge key={tag} variant="secondary" className="shrink-0">
                {tag}
              </Badge>
            ))}
          </div>
        </div>

        {!hideActions && (
          <div className="flex shrink-0 items-center gap-2">
            {!isArchived ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditModalOpen(true)}
                >
                  <RiEditLine />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleArchive()}
                >
                  <RiArchiveLine />
                  Archive
                </Button>
              </>
            ) : null}
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                setDeleteDialogOpen(true)
              }}
            >
              <RiDeleteBinLine />
              Delete
            </Button>
          </div>
        )}
      </div>

      <ProjectModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        project={project as unknown as Project}
        onSuccess={() => void router.invalidate()}
      />

      <ProjectDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        projectName={project.name}
        onConfirm={() => void handleDeleteConfirm()}
        isPending={deleting}
      />
    </div>
  )
}
