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

export type App = {
  id: number
  name: string
  url: string
  description: string | null
  status: 'active' | 'inactive'
  logoPath: string | null
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface AppResponse {
  id: number
  name: string
  url: string
  description: string | null
  status: 'active' | 'inactive'
  logo_path: string | null
  tags?: string[]
  created_at: string
  updated_at: string
}
