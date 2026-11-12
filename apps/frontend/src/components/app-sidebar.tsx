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
  RiAlarmWarningLine,
  RiApps2AddLine,
  RiBroadcastLine,
  RiDashboard2Line,
  RiFolderLine,
  RiKey2Line,
  RiPulseLine,
  RiServerLine,
  RiUserLine,
} from '@remixicon/react'
import type { ComponentProps } from 'react'
import { useSession } from '@/lib/auth-client'

const data: {
  navMain: SidebarNavItem[]
  navUptime: SidebarNavItem[]
} = {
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
  navUptime: [
    {
      title: 'Overview',
      url: '/uptime',
      icon: <RiPulseLine />,
    },
    {
      title: 'Projects',
      url: '/uptime/projects',
      icon: <RiFolderLine />,
    },
    {
      title: 'Monitors',
      url: '/uptime/monitors',
      icon: <RiBroadcastLine />,
    },
    {
      title: 'Incidents',
      url: '/uptime/incidents',
      icon: <RiAlarmWarningLine />,
    },
  ],
}

export function AppSidebar({ ...props }: ComponentProps<typeof Sidebar>) {
  const { data: session } = useSession()

  const user = {
    name: session?.user?.name || 'Loading...',
    email: session?.user?.email || '...',
    avatar:
      session?.user?.image ||
      `https://api.dicebear.com/10.x/identicon/svg?backgroundColor=ffffff&seed=${encodeURIComponent(session?.user?.email || 'default')}`,
  }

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
        <NavMain items={data.navMain} label="Backups" />
        <NavMain items={data.navUptime} label="Uptime" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  )
}
