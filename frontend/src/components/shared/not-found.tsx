import { useSession } from '@/lib/auth-client'
import { RootLayout } from '@/routes/_auth'
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from '@/components/ui/empty'
import { Button } from '@/components/ui/button'
import { Link, Navigate, useRouterState } from '@tanstack/react-router'
import { RiCompassLine } from '@remixicon/react'

export function NotFoundPage() {
  const { data: session, isPending } = useSession()
  const routerState = useRouterState()
  const pathname = routerState.location.pathname

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Checking session...</p>
      </div>
    )
  }

  const isPublicPath = pathname === '/login' || pathname.startsWith('/login/')

  if (!session && !isPublicPath) {
    return <Navigate to="/login" />
  }

  const content = (
    <Empty className="min-h-[400px]">
      <EmptyHeader>
        <div className="flex justify-center text-muted-foreground mb-2">
          <RiCompassLine className="size-10 text-muted-foreground animate-pulse" />
        </div>
        <EmptyTitle className="text-xl font-semibold">Page not found</EmptyTitle>
        <EmptyDescription className="max-w-xs text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild size="lg" className="mt-2">
          <Link to="/">Go to Dashboard</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )

  if (session) {
    return <RootLayout>{content}</RootLayout>
  }

  return content
}
