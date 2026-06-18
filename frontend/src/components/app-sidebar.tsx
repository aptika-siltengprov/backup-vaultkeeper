'use client'

import { AppLogo } from '@/components/app-logo'
import { NavMain } from '@/components/nav-main'
import { NavUser } from '@/components/nav-user'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import type { SidebarNavItem } from '@/types'
import {
  RiApps2AddLine,
  RiDashboard2Line,
  RiKey2Line,
  RiServerLine,
  RiUserLine,
} from '@remixicon/react'
import type { ComponentProps } from 'react'

const data: {
  user: {
    name: string
    email: string
    avatar: string
  }
  navMain: SidebarNavItem[]
} = {
  user: {
    name: 'shadcn',
    email: 'm@example.com',
    avatar: 'https://api.dicebear.com/10.x/notionists-neutral/svg',
  },
  navMain: [
    {
      title: 'Dashboard',
      url: '/',
      icon: <RiDashboard2Line />,
    },
    {
      title: 'Apps',
      url: '/apps',
      icon: <RiApps2AddLine />,
    },
    {
      title: 'App Keys',
      url: '/app-keys',
      icon: <RiKey2Line />,
    },
    {
      title: 'Storage Targets',
      url: '/storage-targets',
      icon: <RiServerLine />,
    },
    {
      title: 'Manage User',
      url: '/users',
      icon: <RiUserLine />,
    },
  ],
}

export function AppSidebar({ ...props }: ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar variant="inset" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <AppLogo />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={data.navMain} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={data.user} />
      </SidebarFooter>
    </Sidebar>
  )
}
