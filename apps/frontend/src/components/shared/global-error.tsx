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
import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { RiAlertLine } from '@remixicon/react'

export function GlobalErrorComponent({ error, reset }: ErrorComponentProps) {
  const { data: session } = useSession()
  const router = useRouter()
  const isDev = import.meta.env.DEV

  const handleTryAgain = () => {
    reset()
    router.invalidate()
  }

  const content = (
    <Empty className="min-h-[400px]">
      <EmptyHeader>
        <div className="flex justify-center text-destructive mb-2">
          <RiAlertLine className="size-10 animate-bounce" />
        </div>
        <EmptyTitle className="text-xl font-semibold">Something went wrong</EmptyTitle>
        <EmptyDescription className="max-w-md text-sm text-muted-foreground w-full">
          {isDev ? (
            <span className="block text-left bg-muted p-3 font-mono text-xs overflow-auto max-h-40 border mt-2">
              {(error instanceof Error ? error.message : null) || String(error)}
              {error instanceof Error && error.stack && (
                <span className="block text-[10px] text-muted-foreground mt-1 whitespace-pre">
                  {error.stack}
                </span>
              )}
            </span>
          ) : (
            'An unexpected error occurred while loading this page.'
          )}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex flex-row gap-2 justify-center">
        <Button onClick={handleTryAgain} variant="default" size="lg">
          Try again
        </Button>
        <Button asChild variant="outline" size="lg">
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
