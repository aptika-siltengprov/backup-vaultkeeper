import { NavMain } from '@/components/nav-main'
import { NavUser } from '@/components/nav-user'
import { ProjectAvatar, ProjectModal, listProjects, type Project } from '@/features/projects'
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
  RiApps2AddLine,
  RiArchiveLine,
  RiCalendarLine,
  RiBroadcastLine,
  RiDashboard2Line,
  RiFocus3Line,
  RiFolderLine,
  RiKey2Line,
  RiPaletteLine,
  RiPulseLine,
  RiServerLine,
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
      title: 'Projects',
      url: '/backups/projects',
      icon: <RiApps2AddLine />,
    },
    {
      title: 'Backup Keys',
      url: '/backup-keys',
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

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: session } = useSession()
  const router = useRouter()
  const [projects, setProjects] = React.useState<Project[]>([])
  const [newProjectOpen, setNewProjectOpen] = React.useState(false)

  const loadProjects = React.useCallback(() => {
    if (typeof fetch !== 'function') return
    listProjects(false)
      .then((list) => {
        setProjects(list)
      })
      .catch(() => {
        // Ignore abort / unauthenticated errors in isolated layout tests
      })
  }, [])

  React.useEffect(() => {
    loadProjects()

    let lastPathname = router.state.location.pathname
    const unsubscribe = router.subscribe('onResolved', () => {
      const nextPathname = router.state.location.pathname
      if (nextPathname === lastPathname) return
      lastPathname = nextPathname
      loadProjects()
    })

    return () => {
      unsubscribe()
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
          <NavMain items={data.navMain} label="Backups" />
          <NavMain items={data.navUptime} label="Uptime" />
          <SidebarGroup>
            <SidebarGroupLabel className="justify-between items-center">
              Tasks &amp; Projects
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
                <SidebarMenuButton asChild tooltip="My Focus">
                  <Link to="/my-focus">
                    <RiFocus3Line />
                    <span>My Focus</span>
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
              {projects.map((project) => (
                <SidebarMenuItem key={project.id}>
                  <SidebarMenuButton asChild tooltip={project.name}>
                    <Link to="/projects/$projectId" params={{ projectId: String(project.id) }}>
                      <ProjectAvatar name={project.name} logoPath={project.logoPath} size="xs" />
                      <span className="truncate">{project.name}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              {/* <SidebarMenuItem>
                <SidebarMenuButton
                  type="button"
                  onClick={() => setNewProjectOpen(true)}
                  tooltip="New project"
                >
                  <RiAddLine />
                  <span>New project</span>
                </SidebarMenuButton>
              </SidebarMenuItem> */}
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
