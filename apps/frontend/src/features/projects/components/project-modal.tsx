import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { RiUpload2Line, RiCloseLine } from '@remixicon/react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { TagInput } from '@/components/shared/tag-input'
import { createProject, updateProject } from '../api/projects-api'
import type { Project } from '../types/project'
import { ProjectAvatar } from './project-avatar'

export interface ProjectModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project?: Project | null
  onSuccess?: (project: Project) => void
}

function suggestProjectKey(name: string): string {
  const words = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)

  if (words.length === 0) return ''
  let candidate =
    words.length >= 2
      ? words
          .map((w) => w[0])
          .join('')
          .slice(0, 6)
      : words[0].slice(0, 4)

  if (!/^[A-Z]/.test(candidate)) {
    candidate = `P${candidate}`
  }
  return candidate.slice(0, 6)
}

export function ProjectModal({ open, onOpenChange, project, onSuccess }: ProjectModalProps) {
  const isEdit = Boolean(project)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState('')
  const [key, setKey] = useState('')
  const [keyTouched, setKeyTouched] = useState(false)
  const [description, setDescription] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null)
  const [clearLogo, setClearLogo] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(project?.name ?? '')
    setKey(project?.key ?? '')
    setKeyTouched(Boolean(project))
    setDescription(project?.description ?? '')
    setTags(project?.tags ?? [])
    setLogoFile(null)
    setLogoPreviewUrl(null)
    setClearLogo(false)
    setError(null)
  }, [open, project])

  useEffect(() => {
    return () => {
      if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl)
    }
  }, [logoPreviewUrl])

  function handleNameChange(value: string) {
    setName(value)
    if (!isEdit && !keyTouched) {
      setKey(suggestProjectKey(value))
    }
  }

  function handleLogoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl)
    setLogoFile(file)
    setLogoPreviewUrl(URL.createObjectURL(file))
    setClearLogo(false)
  }

  function handleClearLogo() {
    if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl)
    setLogoFile(null)
    setLogoPreviewUrl(null)
    setClearLogo(true)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Project name is required')
      return
    }
    if (!isEdit && !/^[A-Z][A-Z0-9]{1,5}$/.test(key)) {
      setError('Project key must be 2–6 uppercase alphanumeric characters starting with a letter')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const saved =
        isEdit && project
          ? await updateProject(project.id, {
              name: name.trim(),
              description: description.trim() || null,
              tags,
              ...(clearLogo ? { clearLogo: true } : {}),
              ...(logoFile ? { logo: logoFile } : {}),
            })
          : await createProject({
              name: name.trim(),
              key,
              description: description.trim() || null,
              tags,
              ...(logoFile ? { logo: logoFile } : {}),
            })

      toast.success(isEdit ? 'Project updated' : 'Project created')
      onOpenChange(false)
      onSuccess?.(saved)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save project'
      setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  const effectiveLogoPath = clearLogo ? null : (logoPreviewUrl ?? project?.logoPath ?? null)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Project' : 'New Project'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update project identity, logo, and tags.'
              : 'Create a unified project for tasks, backups, and uptime.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-4">
            <ProjectAvatar name={name || 'Project'} logoPath={effectiveLogoPath} size="lg" />
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleLogoSelect}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <RiUpload2Line className="mr-1.5 h-3.5 w-3.5" />
                Upload Logo
              </Button>
              {effectiveLogoPath && (
                <Button type="button" variant="ghost" size="sm" onClick={handleClearLogo}>
                  <RiCloseLine className="mr-1 h-3.5 w-3.5" />
                  Clear Logo
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="project-name">Project Name</Label>
              <Input
                id="project-name"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="MeeAtWork"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="project-key">Project Key</Label>
              <Input
                id="project-key"
                value={key}
                disabled={isEdit}
                maxLength={6}
                onChange={(e) => {
                  setKeyTouched(true)
                  setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                }}
                placeholder="MAW"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="project-description">Description</Label>
            <Textarea
              id="project-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional project description"
              rows={2}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Tags</Label>
            <TagInput
              value={tags}
              onChange={setTags}
              suggestionsUrl="/api/projects/tags"
              placeholder="Add tag..."
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {isEdit ? 'Save Changes' : 'Create Project'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
