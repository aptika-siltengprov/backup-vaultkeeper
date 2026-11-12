import { AppSidebar } from '@/components/app-sidebar'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useBreadcrumbs } from '@/hooks/use-breadcrumbs'
import { authClient } from '@/lib/auth-client'
import { RiAlertFill, RiFireLine, RiNotification3Fill } from '@remixicon/react'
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
      <BreadcrumbList>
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

export function RootLayout({ children }: { children?: React.ReactNode } = {}) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
            <div className="flex items-center gap-2">
              <SidebarTrigger className="-ml-1" />
              <LayoutBreadcrumbs />
            </div>
          </header>
          <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 pt-0">
            {children || <Outlet />}
          </div>
        </SidebarInset>
      </SidebarProvider>
      <Toaster
        icons={{
          error: <RiAlertFill className="size-4.5" />,
          success: <RiNotification3Fill className="size-4.5" />,
        }}
      />
    </TooltipProvider>
  )
}

export default RootLayout
