import { useRef } from 'react'
import { RiImageAddLine, RiCloseLine } from '@remixicon/react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { ProjectAvatar } from './project-avatar'

interface ProjectLogoFieldProps {
  name: string
  previewLogoPath: string | null
  hasLogo: boolean
  onFileChange: (file: File) => void
  onClear: () => void
}

export function ProjectLogoField({
  name,
  previewLogoPath,
  hasLogo,
  onFileChange,
  onClear,
}: ProjectLogoFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex items-center gap-4">
      <ProjectAvatar name={name || 'Project'} logoPath={previewLogoPath} size="lg" />
      <div className="flex flex-col gap-2">
        <Label className="text-xs text-muted-foreground">Logo (optional)</Label>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onFileChange(file)
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <RiImageAddLine className="mr-2 h-4 w-4" />
            Upload Logo
          </Button>
          {hasLogo && (
            <Button type="button" variant="ghost" size="sm" onClick={onClear}>
              <RiCloseLine className="mr-2 h-4 w-4" />
              Remove
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
