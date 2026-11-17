import { AppSidebar } from '@/components/app-sidebar'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { PageHeaderProvider } from '@/components/shared/page-header-provider'
import { useBreadcrumbs } from '@/hooks/use-breadcrumbs'
import { usePageHeaderValue } from '@/hooks/use-page-header'
import { useTheme } from '@/components/theme-provider'
import { authClient } from '@/lib/auth-client'
import { RiAlertFill, RiFireLine, RiMoreLine, RiNotification3Fill } from '@remixicon/react'
import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router'
import * as React from 'react'

export const Route = createFileRoute('/_auth')({
  beforeLoad: async () => {
    const session = await authClient.getSession()
    if (!session?.data) {
      throw redirect({
        to: '/login',
      })
    }
  },
  pendingComponent: () => (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <RiFireLine className="h-10 w-10 animate-bounce text-orange-500" />
        <p className="text-sm text-muted-foreground">Checking session...</p>
      </div>
    </div>
  ),
  component: RootLayout,
})

function AsyncCrumbLabel({ label }: { label: string | Promise<string> }) {
  const resolved = typeof label === 'string' ? label : React.use(label)
  return <>{resolved}</>
}

function LayoutBreadcrumbs() {
  const breadcrumbs = useBreadcrumbs()

  if (!breadcrumbs.length) return null

  return (
    <Breadcrumb>
      <BreadcrumbList className="text-xs">
        {breadcrumbs.map((crumb, index) => {
          const isLast = index === breadcrumbs.length - 1
          return (
            <React.Fragment key={index}>
              <BreadcrumbItem className={!isLast ? 'hidden md:block' : ''}>
                {isLast || !crumb.to ? (
                  <BreadcrumbPage>
                    <React.Suspense fallback="…">
                      <AsyncCrumbLabel label={crumb.label} />
                    </React.Suspense>
                  </BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link to={crumb.to}>
                      <React.Suspense fallback="…">
                        <AsyncCrumbLabel label={crumb.label} />
                      </React.Suspense>
                    </Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {!isLast && <BreadcrumbSeparator className="hidden md:block" />}
            </React.Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}

export function NavbarPageInfo() {
  const header = usePageHeaderValue()
  if (!header) return null

  return (
    <div className="flex min-w-0 items-center gap-2">
      <h1 className="truncate text-sm font-semibold tracking-tight">{header.title}</h1>
      {header.description && (
        <>
          <Separator orientation="vertical" className="hidden h-3.5 self-center sm:block" />
          <p className="hidden truncate text-xs text-muted-foreground sm:block">
            {header.description}
          </p>
        </>
      )}
    </div>
  )
}

export function NavbarPageAction() {
  const header = usePageHeaderValue()
  const action = header?.action
  const menuActions = header?.menuActions
  if (!action && !menuActions?.length) return null

  return (
    <div className="flex shrink-0 items-center gap-2">
      {action &&
        (action.to ? (
          <Button
            asChild
            variant={action.variant ?? 'default'}
            aria-label={action.ariaLabel}
            className="shrink-0"
          >
            <Link to={action.to}>
              {action.icon}
              {action.label}
            </Link>
          </Button>
        ) : (
          <Button
            variant={action.variant ?? 'default'}
            onClick={action.onClick}
            disabled={action.disabled}
            aria-label={action.ariaLabel}
            className="shrink-0"
          >
            {action.icon}
            {action.label}
          </Button>
        ))}

      {menuActions && menuActions.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="More actions">
              <RiMoreLine className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            {menuActions.map((item) => (
              <DropdownMenuItem
                key={item.label}
                variant={item.variant}
                disabled={item.disabled}
                onClick={item.onClick}
              >
                {item.icon}
                {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

export function RootLayout({ children }: { children?: React.ReactNode } = {}) {
  const { theme } = useTheme()

  return (
    <TooltipProvider>
      <PageHeaderProvider>
        <SidebarProvider>
          <AppSidebar />
          <SidebarInset>
            <header className="sticky top-0 z-30 rounded-t-xl flex min-h-16 shrink-0 items-center justify-between gap-4 border-b bg-background/95 px-5 py-2.5 backdrop-blur supports-backdrop-filter:bg-background/60">
              <div className="flex min-w-0 items-center">
                <SidebarTrigger className="size-16 -ml-5 -my-2.5 rounded-none rounded-tl-xl shrink-0" />
                <Separator orientation="vertical" className="h-16 -my-2.5 self-center" />
                <div className="flex min-w-0 flex-col gap-0.5 pl-5">
                  <LayoutBreadcrumbs />
                  <NavbarPageInfo />
                </div>
              </div>
              <NavbarPageAction />
            </header>
            <div className="flex min-w-0 flex-1 flex-col space-y-5 p-5">
              {children || <Outlet />}
            </div>
          </SidebarInset>
        </SidebarProvider>
      </PageHeaderProvider>
      <Toaster
        theme={theme}
        icons={{
          error: <RiAlertFill className="size-4.5" />,
          success: <RiNotification3Fill className="size-4.5" />,
        }}
      />
    </TooltipProvider>
  )
}

export default RootLayout
