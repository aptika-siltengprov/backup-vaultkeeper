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

export interface UserResponse {
  id: string
  name: string
  email: string
  username: string | null
  image: string | null
  emailVerified: boolean
  createdAt: string
  updatedAt: string
}

export interface AuthConfigResponse {
  mode: 'password' | 'full'
}
