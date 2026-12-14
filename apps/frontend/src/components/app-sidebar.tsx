import { NavMain } from '@/components/nav-main'
import { NavUser } from '@/components/nav-user'
import { ProjectAvatar, ProjectModal } from '@/features/projects'
import {
  fetchProjectHubSummaries,
  getPinnedProjectsOrdered,
  onProjectHubChanged,
  type ProjectHubSummaryItem,
} from '@/features/project-hub'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { useSession } from '@/lib/auth-client'
import type { SidebarNavItem } from '@/types/platform'
import {
  RiAlarmWarningLine,
  RiApps2AddFill,
  RiArchiveLine,
  RiCalendarLine,
  RiBookOpenLine,
  RiBroadcastLine,
  RiDashboard2Line,
  RiFocus3Line,
  RiFolderLine,
  RiKey2Line,
  RiPaletteLine,
  RiPulseLine,
  RiRobot2Line,
  RiServerLine,
  RiTaskLine,
  RiUserLine,
} from '@remixicon/react'
import { Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { Button } from './ui/button'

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
      title: 'Backup Keys',
      url: '/backup-keys',
      icon: <RiKey2Line />,
    },
    {
      title: 'Agent Keys',
      url: '/agent-keys',
      icon: <RiRobot2Line />,
    },
    {
      title: 'Storage Targets',
      url: '/storage-targets',
      icon: <RiServerLine />,
    },
    {
      title: 'Client Docs',
      url: '/client-docs',
      icon: <RiBookOpenLine />,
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

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: session } = useSession()
  const router = useRouter()
  const [pinnedProjects, setPinnedProjects] = React.useState<ProjectHubSummaryItem[]>([])
  const [newProjectOpen, setNewProjectOpen] = React.useState(false)

  const loadProjects = React.useCallback(() => {
    if (typeof fetch !== 'function') return
    fetchProjectHubSummaries()
      .then((list) => {
        setPinnedProjects(getPinnedProjectsOrdered(list))
      })
      .catch(() => {
        // Ignore abort / unauthenticated errors in isolated layout tests
      })
  }, [])

  React.useEffect(() => {
    loadProjects()

    let lastPathname = router.state.location.pathname
    const unsubscribeRouter = router.subscribe('onResolved', () => {
      const nextPathname = router.state.location.pathname
      if (nextPathname === lastPathname) return
      lastPathname = nextPathname
      loadProjects()
    })
    const unsubscribeHub = onProjectHubChanged(loadProjects)

    return () => {
      unsubscribeRouter()
      unsubscribeHub()
    }
  }, [loadProjects, router])

  const user = {
    name: session?.user?.name || 'Loading...',
    email: session?.user?.email || '...',
    avatar:
      session?.user?.image ||
      `https://api.dicebear.com/10.x/critters/svg?seed=${encodeURIComponent(session?.user?.email || 'default')}`,
  }

  return (
    <>
      <Sidebar variant="inset" {...props}>
        <SidebarHeader>
          <NavUser user={user} />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel className="justify-between items-center">
              Projects
              <Button
                variant="secondary"
                size="sm"
                aria-label="+ New project"
                onClick={() => setNewProjectOpen(true)}
              >
                <RiApps2AddFill />
              </Button>
            </SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="All Projects">
                  <Link to="/projects">
                    <RiFolderLine />
                    <span>All Projects</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {pinnedProjects.map((project) => (
                <SidebarMenuItem key={project.id}>
                  <SidebarMenuButton asChild tooltip={project.name}>
                    <Link to="/projects/$projectId" params={{ projectId: String(project.id) }}>
                      <ProjectAvatar name={project.name} logoPath={project.logoUrl} size="xs" />
                      <span className="truncate">{project.name}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
          <NavMain items={data.navMain} label="Backups" />
          <NavMain items={data.navUptime} label="Uptime" />
          <SidebarGroup>
            <SidebarGroupLabel>Tasks</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="My Focus">
                  <Link to="/my-focus">
                    <RiFocus3Line />
                    <span>My Focus</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="All Tasks">
                  <Link to="/tasks">
                    <RiTaskLine />
                    <span>All Tasks</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Calendar">
                  <Link to="/calendar">
                    <RiCalendarLine />
                    <span>Calendar</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Archived">
                  <Link to="/archived">
                    <RiArchiveLine />
                    <span>Archived</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarGroupLabel>Development</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Design System">
                  <Link to="/design-system">
                    <RiPaletteLine />
                    <span>Design System</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <ProjectModal
        open={newProjectOpen}
        onOpenChange={setNewProjectOpen}
        onSuccess={(created) => {
          loadProjects()
          void router.navigate({
            to: '/projects/$projectId',
            params: { projectId: String(created.id) },
          })
        }}
      />
    </>
  )
}
