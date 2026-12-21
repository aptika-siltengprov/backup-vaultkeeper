import { NavMain } from '@/components/nav-main'
import { NavUser } from '@/components/nav-user'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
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
  RiShieldLine,
  RiTaskLine,
  RiUserLine,
} from '@remixicon/react'
import { Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { Button } from './ui/button'

const data: {
  navMain: SidebarNavItem[]
  navCredentials: SidebarNavItem[]
  navUptime: SidebarNavItem[]
  navAdmin: SidebarNavItem[]
} = {
  navMain: [
    {
      title: 'Dashboard',
      url: '/',
      icon: <RiDashboard2Line />,
    },
    {
      title: 'Storage Targets',
      url: '/storage-targets',
      icon: <RiServerLine />,
    },
  ],
  navCredentials: [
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
  navAdmin: [
    {
      title: 'Manage User',
      url: '/users',
      icon: <RiUserLine />,
    },
    {
      title: 'Client Docs',
      url: '/client-docs',
      icon: <RiBookOpenLine />,
    },
    {
      title: 'Design System',
      url: '/design-system',
      icon: <RiPaletteLine />,
    },
  ],
}

const PINNED_PROJECT_TABS = [
  { label: 'Overview', tab: 'overview', icon: RiDashboard2Line },
  { label: 'Tasks', tab: 'tasks', icon: RiTaskLine },
  { label: 'Backups', tab: 'backups', icon: RiArchiveLine },
  { label: 'Uptime', tab: 'uptime', icon: RiPulseLine },
  { label: 'Dependencies', tab: 'dependencies', icon: RiShieldLine },
] as const

function PinnedProjectItem({ project }: { project: ProjectHubSummaryItem }) {
  const [open, setOpen] = React.useState(false)
  const closeTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const projectId = String(project.id)

  const handleMouseEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current)
      closeTimeoutRef.current = null
    }
    setOpen(true)
  }

  const handleMouseLeave = () => {
    closeTimeoutRef.current = setTimeout(() => {
      setOpen(false)
    }, 150)
  }

  React.useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current)
    }
  }, [])

  return (
    <SidebarMenuItem onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <SidebarMenuButton asChild>
            <Link to="/projects/$projectId" params={{ projectId }}>
              <ProjectAvatar name={project.name} logoPath={project.logoUrl} size="xs" />
              <span className="truncate">{project.name}</span>
            </Link>
          </SidebarMenuButton>
        </PopoverTrigger>
        <PopoverContent
          side="right"
          align="start"
          sideOffset={8}
          className="w-56 p-2"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          <div className="mb-1.5 flex items-center gap-2 border-b px-1 pb-1.5">
            <ProjectAvatar name={project.name} logoPath={project.logoUrl} size="xs" />
            <span className="truncate text-xs font-medium text-popover-foreground">
              {project.name}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {PINNED_PROJECT_TABS.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.tab}
                  to="/projects/$projectId"
                  params={{ projectId }}
                  search={{ tab: item.tab }}
                  onClick={() => setOpen(false)}
                  className="flex flex-col items-center justify-center gap-1 rounded-md border border-border/60 bg-muted/30 px-2 py-2.5 text-xs font-medium text-popover-foreground transition-colors hover:border-border hover:bg-accent hover:text-accent-foreground"
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </div>
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  )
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
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Dependencies">
                  <Link to="/dependencies">
                    <RiShieldLine />
                    <span>Dependencies</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {pinnedProjects.map((project) => (
                <PinnedProjectItem key={project.id} project={project} />
              ))}
            </SidebarMenu>
          </SidebarGroup>
          <NavMain items={data.navMain} label="Backups" />
          <NavMain items={data.navCredentials} label="Credentials" />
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
          <NavMain items={data.navAdmin} label="Admin" />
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
