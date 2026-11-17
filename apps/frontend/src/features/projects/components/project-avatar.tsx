import { useMemo } from 'react'
import { createAvatar } from '@dicebear/core'
import { bottts } from '@dicebear/collection'
import { cn } from '@/lib/utils'

const SIZE_CLASSES = {
  xs: 'h-4 w-4 rounded-sm',
  sm: 'h-5 w-5 rounded',
  md: 'h-7 w-7 rounded-md',
  lg: 'h-10 w-10 rounded-lg',
} as const

export interface ProjectAvatarProps {
  name: string
  logoPath?: string | null
  size?: keyof typeof SIZE_CLASSES
  className?: string
}

export function getProjectIdenticonDataUri(name: string): string {
  const seed = name.trim() || 'project'
  return createAvatar(bottts, { seed }).toDataUri()
}

export function ProjectAvatar({ name, logoPath, size = 'sm', className }: ProjectAvatarProps) {
  const fallbackUri = useMemo(() => getProjectIdenticonDataUri(name), [name])
  const src = logoPath || fallbackUri

  return (
    <img
      src={src}
      alt={name}
      className={cn('shrink-0 object-cover bg-muted', SIZE_CLASSES[size], className)}
    />
  )
}
