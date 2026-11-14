import type { ReactNode } from 'react'

export interface SidebarNavItem {
  title: string
  url: string
  icon: ReactNode
  isActive?: boolean
  items?: {
    title: string
    url: string
  }[]
}

export type UserResponse = {
  id: string
  name: string
  email: string
  username: string | null
  image: string | null
  emailVerified: boolean
  createdAt: string
  updatedAt: string
}

// Re-export bounded context types for backward compatibility across legacy callers
export * from '@/features/backup/types'
export * from '@/features/tasks/types'
export * from '@/features/uptime/types'
